import { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, MicOff, X } from 'lucide-react';
import {
  createSwedishRecognizer,
  describeSpeechError,
  isVoiceInputSupported,
  type SpeechRecognitionLike,
} from '../lib/voice';

interface ZoneNoteInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  variant?: 'page' | 'camera';
}

function formatSpokenZone(text: string): string {
  const cleaned = text.trim().replace(/[.!?]+$/, '');
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function ZoneNoteInput({
  value,
  onChange,
  placeholder = 'T.ex. "Arbetsbänken", "Hylla 2", "Blå plastbacken"',
  variant = 'page',
}: ZoneNoteInputProps) {
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognizerRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceSupported = useMemo(() => isVoiceInputSupported(), []);

  useEffect(() => {
    return () => {
      recognizerRef.current?.abort();
    };
  }, []);

  const toggleDictation = () => {
    setVoiceError(null);

    if (isListening) {
      recognizerRef.current?.stop();
      setIsListening(false);
      return;
    }

    const recognizer = createSwedishRecognizer();
    if (!recognizer) {
      setVoiceError('Röstinmatning stöds inte i denna webbläsare.');
      return;
    }

    recognizerRef.current = recognizer;

    recognizer.onstart = () => {
      setIsListening(true);
    };

    recognizer.onresult = (event) => {
      let combined = '';
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0]?.transcript || '';
      }
      const formatted = formatSpokenZone(combined);
      if (formatted) {
        onChange(formatted);
      }
    };

    recognizer.onerror = (event) => {
      setIsListening(false);
      const msg = describeSpeechError(event.error);
      if (msg) setVoiceError(msg);
    };

    recognizer.onend = () => {
      setIsListening(false);
      recognizerRef.current = null;
    };

    try {
      recognizer.start();
    } catch {
      setIsListening(false);
      setVoiceError('Kunde inte starta mikrofonen.');
    }
  };

  const isCamera = variant === 'camera';

  return (
    <div className="w-full">
      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={isListening ? 'Lyssnar på delplats...' : placeholder}
          className={`w-full rounded-xl border text-white focus:outline-none ${
            isCamera
              ? `bg-black/55 py-2 pl-3 text-xs backdrop-blur-md placeholder:text-slate-300/75 ${
                  value ? 'pr-16' : 'pr-10'
                } ${
                  isListening
                    ? 'border-rose-400 ring-2 ring-rose-500/35'
                    : 'border-white/20 focus:border-amber-400'
                }`
              : `bg-slate-950 py-2.5 pl-3.5 text-sm placeholder:text-slate-500 ${
                  value ? 'pr-20' : 'pr-12'
                } ${
                  isListening
                    ? 'border-rose-400 ring-2 ring-rose-500/30'
                    : 'border-slate-700 focus:border-amber-400'
                }`
          }`}
        />

        <div className="absolute right-1.5 flex items-center gap-1">
          {value && !isListening && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label="Rensa delplats"
              title="Rensa delplats"
              className={`flex items-center justify-center rounded-lg text-slate-400 transition hover:text-white ${
                isCamera ? 'h-6 w-6 hover:bg-white/15' : 'h-7 w-7 hover:bg-slate-800'
              }`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {voiceSupported && (
            <button
              type="button"
              onClick={toggleDictation}
              aria-label={isListening ? 'Sluta läsa in delplats' : 'Läs in delplats med röst'}
              title={isListening ? 'Sluta lyssna' : 'Säg delplats (svenska)'}
              className={`flex items-center justify-center rounded-lg transition ${
                isCamera ? 'h-7 w-7' : 'h-8 w-8'
              } ${
                isListening
                  ? 'animate-pulse bg-rose-500 text-white shadow-md shadow-rose-500/40'
                  : isCamera
                    ? 'bg-amber-500/90 text-slate-950 hover:bg-amber-400'
                    : 'bg-slate-800 text-amber-400 hover:bg-slate-700 hover:text-amber-300'
              }`}
            >
              {isListening ? (
                <MicOff className={isCamera ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
              ) : (
                <Mic className={isCamera ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
              )}
            </button>
          )}
        </div>
      </div>

      {voiceError && (
        <p className="mt-1 text-[11px] text-amber-300">{voiceError}</p>
      )}
    </div>
  );
}
