import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Clock,
  History,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  PhoneOff,
  Search,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { canUseAI, localKeywordSearch } from '../lib/ai';
import {
  createSwedishRecognizer,
  describeSpeechError,
  isVoiceInputSupported,
  isVoiceOutputSupported,
  speakSwedish,
  stopSpeaking,
  unlockSpeechSynthesis,
  type SpeechRecognitionLike,
} from '../lib/voice';
import { AnnotatedPhoto } from '../components/AnnotatedPhoto';
import { SwipeToDelete } from '../components/SwipeToDelete';
import { formatRelativeDateSv } from '../components/LocationBadge';
import type {
  ConversationTurn,
  Observation,
  PhotoRecord,
  SearchAnswer,
} from '../types/inventory';

interface SearchPageProps {
  onOpenPhoto: (photo: PhotoRecord, observationId?: string) => void;
  onGoCapture: () => void;
}

const EXAMPLE_QUERIES = [
  'Var är min fogsvans?',
  'Har jag någon träskruv?',
  'Var ligger skruvdragaren?',
  'Något att måla med?',
];

const LOCAL_STOP_PHRASE =
  /^(stopp|sluta|sluta lyssna|avsluta|avbryt|hejdå|hej då|tack det räcker|tack, det räcker|det räcker|det var bra|tack det var bra)[.!?]*$/i;

export function SearchPage({ onOpenPhoto, onGoCapture }: SearchPageProps) {
  const { mode, photos, observations, runSearch, deleteObservation } = useApp();
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<SearchAnswer | null>(null);

  // Open-ended voice conversation state
  const [voiceSessionActive, setVoiceSessionActive] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [lastQueryWasVoice, setLastQueryWasVoice] = useState(false);
  const [conversationHistory, setConversationHistory] = useState<ConversationTurn[]>([]);

  const voiceSessionActiveRef = useRef(false);
  const conversationHistoryRef = useRef<ConversationTurn[]>([]);
  const recognizerRef = useRef<SpeechRecognitionLike | null>(null);
  const latestTranscriptRef = useRef('');
  const silenceCountRef = useRef(0);
  const restartTimerRef = useRef<number | null>(null);
  const hadFatalErrorRef = useRef(false);

  const voiceSupported = useMemo(() => isVoiceInputSupported(), []);
  const ttsSupported = useMemo(() => isVoiceOutputSupported(), []);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const endVoiceSession = useCallback(
    (notice?: string) => {
      voiceSessionActiveRef.current = false;
      setVoiceSessionActive(false);
      clearRestartTimer();
      if (recognizerRef.current) {
        try {
          recognizerRef.current.abort();
        } catch {
          // Ignore
        }
        recognizerRef.current = null;
      }
      stopSpeaking();
      setIsListening(false);
      setIsSpeaking(false);
      if (notice !== undefined) {
        setVoiceNotice(notice);
      }
    },
    [clearRestartTimer]
  );

  useEffect(() => {
    return () => {
      voiceSessionActiveRef.current = false;
      clearRestartTimer();
      recognizerRef.current?.abort();
      stopSpeaking();
    };
  }, [clearRestartTimer]);

  const photoMap = useMemo(() => {
    const map = new Map<string, PhotoRecord>();
    photos.forEach((p) => map.set(p.id, p));
    return map;
  }, [photos]);

  const obsMap = useMemo(() => {
    const map = new Map<string, Observation>();
    observations.forEach((o) => map.set(o.id, o));
    return map;
  }, [observations]);

  const instantMatches = useMemo(() => {
    if (!query.trim()) return [];
    return localKeywordSearch(query, observations).slice(0, 5);
  }, [query, observations]);

  // Ref to allow mutual recursion between startListeningTurn and executeSearch cleanly
  const startListeningTurnRef = useRef<() => void>(() => undefined);

  const scheduleNextListenTurn = useCallback(
    (delayMs: number) => {
      clearRestartTimer();
      if (!voiceSessionActiveRef.current) return;
      restartTimerRef.current = window.setTimeout(() => {
        restartTimerRef.current = null;
        if (voiceSessionActiveRef.current) {
          startListeningTurnRef.current();
        }
      }, delayMs);
    },
    [clearRestartTimer]
  );

  const handleSpeakText = useCallback(
    (text: string, onComplete?: () => void) => {
      speakSwedish(text, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => {
          setIsSpeaking(false);
          onComplete?.();
        },
      });
    },
    []
  );

  const handleStopSpeaking = useCallback(() => {
    stopSpeaking();
    setIsSpeaking(false);
  }, []);

  const executeSearch = useCallback(
    async (text: string, options?: { fromVoice?: boolean }) => {
      const q = text.trim();
      if (!q) return;
      const fromVoice = Boolean(options?.fromVoice);

      clearRestartTimer();
      stopSpeaking();
      setIsSpeaking(false);
      setQuery(q);
      setLastQueryWasVoice(fromVoice);
      setSearching(true);
      setSearchError(null);
      if (!fromVoice) {
        setVoiceNotice(null);
      }

      try {
        const res = await runSearch(q, {
          fromVoice,
          history: conversationHistoryRef.current,
        });
        setAnswer(res);

        const appended: ConversationTurn[] = [
          ...conversationHistoryRef.current,
          { role: 'user', text: q },
          {
            role: 'assistant',
            text: res.answer,
            observationIds: [
              ...res.primaryObservationIds,
              ...res.historicalObservationIds,
            ].slice(0, 6),
          },
        ];
        const nextHistory = appended.slice(-12);
        conversationHistoryRef.current = nextHistory;
        setConversationHistory(nextHistory);

        if (fromVoice && res.answer) {
          if (res.shouldEndConversation) {
            voiceSessionActiveRef.current = false;
            setVoiceSessionActive(false);
            handleSpeakText(res.answer);
          } else {
            handleSpeakText(res.answer, () => {
              if (voiceSessionActiveRef.current) {
                scheduleNextListenTurn(380);
              }
            });
          }
        } else if (fromVoice && voiceSessionActiveRef.current) {
          scheduleNextListenTurn(400);
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        setSearchError(message);
        if (fromVoice) {
          handleSpeakText('Oj, något gick fel vid sökningen. Försök gärna igen.', () => {
            if (voiceSessionActiveRef.current) {
              scheduleNextListenTurn(450);
            }
          });
        }
      } finally {
        setSearching(false);
      }
    },
    [runSearch, clearRestartTimer, handleSpeakText, scheduleNextListenTurn]
  );

  const startListeningTurn = useCallback(() => {
    if (!voiceSessionActiveRef.current) return;
    clearRestartTimer();

    const recognizer = createSwedishRecognizer();
    if (!recognizer) {
      endVoiceSession('Röstinmatning stöds tyvärr inte i denna webbläsare.');
      return;
    }

    recognizerRef.current = recognizer;
    latestTranscriptRef.current = '';
    hadFatalErrorRef.current = false;

    recognizer.onstart = () => {
      setIsListening(true);
      setVoiceNotice(null);
    };

    recognizer.onresult = (event) => {
      let combined = '';
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0]?.transcript || '';
      }
      const cleaned = combined.trim();
      if (cleaned) {
        silenceCountRef.current = 0;
        latestTranscriptRef.current = cleaned;
        setQuery(cleaned);
      }
    };

    recognizer.onerror = (event) => {
      setIsListening(false);
      if (event.error === 'no-speech' || event.error === 'aborted') {
        return;
      }
      hadFatalErrorRef.current = true;
      const msg = describeSpeechError(event.error);
      endVoiceSession(msg || 'Röstigenkänningen avbröts.');
    };

    recognizer.onend = () => {
      setIsListening(false);
      recognizerRef.current = null;

      if (!voiceSessionActiveRef.current || hadFatalErrorRef.current) {
        return;
      }

      const spoken = latestTranscriptRef.current.trim();
      latestTranscriptRef.current = '';

      if (spoken) {
        silenceCountRef.current = 0;

        if (LOCAL_STOP_PHRASE.test(spoken)) {
          voiceSessionActiveRef.current = false;
          setVoiceSessionActive(false);
          setQuery('');
          handleSpeakText('Okej, jag slutar lyssna.');
          return;
        }

        void executeSearch(spoken, { fromVoice: true });
        return;
      }

      // No speech detected in this listening window — keep conversation open briefly, then pause cleanly
      silenceCountRef.current += 1;
      if (silenceCountRef.current <= 2) {
        scheduleNextListenTurn(350);
      } else {
        endVoiceSession(
          'Röstsamtalet pausades efter en stunds tystnad — tryck på mikrofonen för att fortsätta.'
        );
      }
    };

    try {
      recognizer.start();
    } catch {
      setIsListening(false);
      if (voiceSessionActiveRef.current) {
        endVoiceSession('Kunde inte starta mikrofonen. Tryck på mikrofonen igen.');
      }
    }
  }, [clearRestartTimer, endVoiceSession, executeSearch, handleSpeakText, scheduleNextListenTurn]);

  useEffect(() => {
    startListeningTurnRef.current = startListeningTurn;
  }, [startListeningTurn]);

  const toggleVoiceSession = () => {
    if (voiceSessionActiveRef.current || isListening) {
      endVoiceSession(undefined);
      setVoiceNotice(null);
      return;
    }

    // Unlock audio synthesis inside the direct tap so async AI replies can speak on mobile
    unlockSpeechSynthesis();
    setIsSpeaking(false);
    setVoiceNotice(null);
    setSearchError(null);
    silenceCountRef.current = 0;
    voiceSessionActiveRef.current = true;
    setVoiceSessionActive(true);
    startListeningTurn();
  };

  const handleInterruptAndListen = () => {
    if (!voiceSessionActiveRef.current) return;
    unlockSpeechSynthesis();
    stopSpeaking();
    setIsSpeaking(false);
    silenceCountRef.current = 0;
    startListeningTurn();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (voiceSessionActiveRef.current) {
      endVoiceSession(undefined);
    }
    void executeSearch(query, { fromVoice: false });
  };

  const primaryObs = useMemo(
    () =>
      (answer?.primaryObservationIds || [])
        .map((id) => obsMap.get(id))
        .filter((o): o is Observation => Boolean(o)),
    [answer, obsMap]
  );

  const historicalObs = useMemo(
    () =>
      (answer?.historicalObservationIds || [])
        .map((id) => obsMap.get(id))
        .filter((o): o is Observation => Boolean(o)),
    [answer, obsMap]
  );

  const recentObs = useMemo(() => observations.slice(0, 6), [observations]);
  const aiActive = canUseAI(mode);

  return (
    <div className="space-y-6">
      {/* Hero Search Card */}
      <section className="rounded-3xl border border-slate-800 bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 p-5 shadow-xl sm:p-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Var är mina grejer?
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Tryck på mikrofonen för ett öppet röstsamtal (ställer följdfrågor utan knapptryck),
              eller skriv din fråga nedan.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
              aiActive
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25'
                : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/25'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {aiActive ? 'Gemini AI aktiv' : 'Lokalt nyckelordssök'}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="relative flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isListening
                  ? 'Lyssnar på din fråga...'
                  : voiceSessionActive
                    ? 'Öppet röstsamtal aktivt...'
                    : 'T.ex. "Var är min fogsvans?" eller "Har jag träskruv?"'
              }
              className={`w-full rounded-2xl border bg-slate-950/90 py-3.5 pr-14 pl-12 text-base text-white placeholder:text-slate-500 focus:outline-none ${
                voiceSessionActive
                  ? 'border-rose-400 ring-2 ring-rose-500/30'
                  : 'border-slate-700 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20'
              }`}
            />

            {voiceSupported && (
              <button
                type="button"
                onClick={toggleVoiceSession}
                aria-label={voiceSessionActive ? 'Avsluta röstsamtal' : 'Starta öppet röstsamtal'}
                title={voiceSessionActive ? 'Avsluta röstsamtal' : 'Starta öppet röstsamtal'}
                className={`absolute top-1/2 right-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl transition ${
                  voiceSessionActive
                    ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/40 hover:bg-rose-400'
                    : 'bg-slate-800 text-amber-400 hover:bg-slate-700 hover:text-amber-300'
                } ${isListening ? 'animate-pulse' : ''}`}
              >
                {voiceSessionActive ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-500 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400 disabled:opacity-50"
          >
            {searching ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Söker...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Fråga AI
              </>
            )}
          </button>
        </form>

        {/* Active open-ended voice conversation status bar */}
        {voiceSessionActive && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-100">
            <div className="flex items-center gap-2.5">
              {isListening ? (
                <>
                  <span className="h-2.5 w-2.5 animate-ping rounded-full bg-rose-400" />
                  <span className="font-medium">
                    Lyssnar... ställ en fråga eller följdfråga (säg &ldquo;stopp&rdquo; för att
                    avsluta)
                  </span>
                </>
              ) : searching ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
                  <span className="font-medium text-amber-200">Letar i din inventering...</span>
                </>
              ) : isSpeaking ? (
                <>
                  <Volume2 className="h-4 w-4 animate-pulse text-emerald-300" />
                  <span className="font-medium text-emerald-200">
                    Svarar — lyssnar automatiskt igen när svaret är klart
                  </span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4 text-rose-300" />
                  <span className="font-medium">Röstsamtal aktivt...</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isSpeaking && (
                <button
                  type="button"
                  onClick={handleInterruptAndListen}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                >
                  <Mic className="h-3 w-3" />
                  Avbryt &amp; fråga
                </button>
              )}
              <button
                type="button"
                onClick={() => endVoiceSession(undefined)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/35"
              >
                <PhoneOff className="h-3 w-3" />
                Avsluta
              </button>
            </div>
          </div>
        )}

        {voiceNotice && !voiceSessionActive && (
          <div className="mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
            {voiceNotice}
          </div>
        )}

        {/* Example prompt pills */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {EXAMPLE_QUERIES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                if (voiceSessionActiveRef.current) endVoiceSession(undefined);
                void executeSearch(example, { fromVoice: false });
              }}
              className="rounded-full border border-slate-800 bg-slate-900/90 px-3 py-1 text-xs text-slate-300 transition hover:border-amber-400/40 hover:text-amber-200"
            >
              {example}
            </button>
          ))}
          {conversationHistory.length > 0 && (
            <button
              type="button"
              onClick={() => {
                conversationHistoryRef.current = [];
                setConversationHistory([]);
                setAnswer(null);
                setQuery('');
              }}
              className="ml-auto text-[11px] text-slate-500 hover:text-slate-300"
            >
              Rensa samtal ({Math.floor(conversationHistory.length / 2)})
            </button>
          )}
        </div>

        {/* Instant match preview while typing (before submitting AI search) */}
        {query.trim().length >= 2 &&
          !voiceSessionActive &&
          !isListening &&
          !searching &&
          instantMatches.length > 0 &&
          answer?.query !== query.trim() && (
            <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-950/80 p-3">
              <div className="mb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                Snabbträffar medan du skriver
              </div>
              <div className="space-y-1.5">
                {instantMatches.map((obs) => {
                  const photo = photoMap.get(obs.photoId);
                  return (
                    <button
                      key={obs.id}
                      type="button"
                      onClick={() => photo && onOpenPhoto(photo, obs.id)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-800/80"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-white">{obs.name}</div>
                        <div className="truncate text-xs text-slate-400">
                          {obs.locationName} · {obs.placement}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] text-amber-300">
                        {formatRelativeDateSv(obs.observedAt)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
      </section>

      {searchError && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {searchError}
        </div>
      )}

      {/* AI Search Answer */}
      {answer && (
        <section className="space-y-4">
          <div className="rounded-3xl border border-amber-500/30 bg-slate-900/90 p-5 shadow-xl">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
                <Sparkles className="h-4 w-4" />
                <span>{answer.usedAI ? 'AI-svar' : 'Söksvar'}</span>
                {lastQueryWasVoice && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-300">
                    <Mic className="h-3 w-3" />
                    Röstsamtal
                  </span>
                )}
                <span className="text-slate-500">· &ldquo;{answer.query}&rdquo;</span>
              </div>

              {ttsSupported && (
                <button
                  type="button"
                  onClick={() =>
                    isSpeaking ? handleStopSpeaking() : handleSpeakText(answer.answer)
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    isSpeaking
                      ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40 hover:bg-rose-500/30'
                      : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {isSpeaking ? (
                    <>
                      <Square className="h-3 w-3 fill-current" />
                      Stoppa röst
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                      Läs upp
                    </>
                  )}
                </button>
              )}
            </div>
            <p className="text-base leading-relaxed font-medium text-slate-100">{answer.answer}</p>

            {answer.relatedSuggestions.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {answer.relatedSuggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      if (voiceSessionActiveRef.current) endVoiceSession(undefined);
                      void executeSearch(s, { fromVoice: false });
                    }}
                    className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300 hover:bg-slate-700 hover:text-white"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Primary ("Senast sedd") Photo Cards */}
          {primaryObs.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {primaryObs.map((obs) => {
                const photo = photoMap.get(obs.photoId);
                if (!photo) return null;
                const siblings = observations.filter((o) => o.photoId === photo.id);

                return (
                  <div
                    key={obs.id}
                    className="overflow-hidden rounded-2xl border border-amber-400/40 bg-slate-900 shadow-lg"
                  >
                    <div
                      onClick={() => onOpenPhoto(photo, obs.id)}
                      className="cursor-pointer bg-slate-950 p-2"
                    >
                      <AnnotatedPhoto
                        imageUrl={photo.imageUrl}
                        alt={obs.name}
                        observations={siblings}
                        highlightedIds={[obs.id]}
                        selectedId={obs.id}
                        showAllBoxes={false}
                      />
                    </div>
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                            <Clock className="h-3 w-3" />
                            Senast sedd {formatRelativeDateSv(obs.observedAt)}
                          </span>
                          <h3 className="mt-2 text-lg font-bold text-white">{obs.name}</h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenPhoto(photo, obs.id)}
                          className="shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                        >
                          Öppna foto
                        </button>
                      </div>

                      <div className="mt-2 flex items-center gap-1.5 text-sm font-medium text-amber-300">
                        <MapPin className="h-4 w-4 shrink-0" />
                        <span>{obs.locationName}</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-300">{obs.placement}</p>
                      {obs.description && (
                        <p className="mt-1 text-xs text-slate-400">{obs.description}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Earlier sightings (History!) */}
          {historicalObs.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                <History className="h-4 w-4 text-slate-400" />
                Tidigare observationer (historik)
              </div>
              <div className="space-y-2">
                {historicalObs.map((obs) => {
                  const photo = photoMap.get(obs.photoId);
                  return (
                    <SwipeToDelete
                      key={obs.id}
                      onDelete={() => deleteObservation(obs.id)}
                      deleteLabel="Ta bort"
                      className="rounded-xl"
                    >
                      <button
                        type="button"
                        onClick={() => photo && onOpenPhoto(photo, obs.id)}
                        className="flex w-full items-center gap-3 rounded-xl border border-slate-800 bg-slate-950 p-2.5 text-left transition hover:border-slate-700"
                      >
                        {photo && (
                          <img
                            src={photo.thumbnailUrl || photo.imageUrl}
                            alt={obs.name}
                            className="h-12 w-12 shrink-0 rounded-lg object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-slate-200">
                            {obs.name}
                          </div>
                          <div className="truncate text-xs text-slate-400">
                            {obs.locationName} — {obs.placement}
                          </div>
                        </div>
                        <span className="shrink-0 text-xs text-slate-500">
                          {formatRelativeDateSv(obs.observedAt)}
                        </span>
                      </button>
                    </SwipeToDelete>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Empty state or Recently inventoried strip */}
      {observations.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
            <Camera className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-semibold text-white">Börja bygg din databas</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
            Ta några foton i garaget, förrådet eller uthuset så katalogiserar Gemini automatiskt
            alla prylar med plats och markeringar.
          </p>
          <button
            type="button"
            onClick={onGoCapture}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <Camera className="h-4 w-4" />
            Gå till Inventera
          </button>
        </section>
      ) : (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-300">Senast inventerade prylar</h2>
            <span className="text-xs text-slate-500">{observations.length} totalt</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {recentObs.map((obs) => {
              const photo = photoMap.get(obs.photoId);
              return (
                <SwipeToDelete
                  key={obs.id}
                  onDelete={() => deleteObservation(obs.id)}
                  deleteLabel="Ta bort"
                >
                  <button
                    type="button"
                    onClick={() => photo && onOpenPhoto(photo, obs.id)}
                    className="group flex w-full items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-3 text-left transition hover:border-amber-400/40"
                  >
                    {photo ? (
                      <img
                        src={photo.thumbnailUrl || photo.imageUrl}
                        alt={obs.name}
                        className="h-14 w-14 shrink-0 rounded-xl object-cover ring-1 ring-slate-800"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-500">
                        <MapPin className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-white group-hover:text-amber-300">
                        {obs.name}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-amber-400/90">
                        {obs.locationName}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">{obs.placement}</div>
                    </div>
                  </button>
                </SwipeToDelete>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
