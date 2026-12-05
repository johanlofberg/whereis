export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isVoiceInputSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isVoiceOutputSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function createSwedishRecognizer(): SpeechRecognitionLike | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = 'sv-SE';
  rec.continuous = false;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  return rec;
}

/**
 * Unlocks Web Speech Synthesis on iOS Safari / Android Chrome during a direct user tap
 * so async AI responses can be spoken automatically after awaiting Gemini.
 */
export function unlockSpeechSynthesis(): void {
  if (!isVoiceOutputSupported()) return;
  try {
    window.speechSynthesis.cancel();
    // Preload voices list on browsers that populate it lazily
    window.speechSynthesis.getVoices();
    const warmup = new SpeechSynthesisUtterance('');
    warmup.lang = 'sv-SE';
    warmup.volume = 0;
    window.speechSynthesis.speak(warmup);
  } catch {
    // Ignore browser quirks
  }
}

export function stopSpeaking(): void {
  if (!isVoiceOutputSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}

function pickSwedishVoice(): SpeechSynthesisVoice | null {
  if (!isVoiceOutputSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const svVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('sv'));
  if (svVoices.length === 0) return null;

  // Prefer natural/enhanced/Google/Apple voices when available
  const preferred = svVoices.find((v) =>
    /google|alva|klara|oskar|sofie|natural|enhanced|premium/i.test(v.name)
  );
  return preferred || svVoices[0];
}

export function speakSwedish(
  text: string,
  callbacks?: { onStart?: () => void; onEnd?: () => void }
): void {
  if (!isVoiceOutputSupported() || !text.trim()) {
    callbacks?.onEnd?.();
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.lang = 'sv-SE';
    utterance.rate = 1.02;
    utterance.pitch = 1.0;

    const voice = pickSwedishVoice();
    if (voice) {
      utterance.voice = voice;
    }

    utterance.onstart = () => callbacks?.onStart?.();
    utterance.onend = () => callbacks?.onEnd?.();
    utterance.onerror = () => callbacks?.onEnd?.();

    window.speechSynthesis.speak(utterance);
  } catch {
    callbacks?.onEnd?.();
  }
}

export function describeSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Mikrofonbehörighet nekades. Tillåt mikrofon i webbläsaren och försök igen.';
    case 'no-speech':
      return 'Hörde inget tal — tryck på mikrofonen och fråga t.ex. "Var är min fogsvans?".';
    case 'audio-capture':
      return 'Hittade ingen mikrofon på enheten.';
    case 'network':
      return 'Nätverksfel vid röstigenkänning. Försök igen.';
    case 'aborted':
      return '';
    default:
      return `Kunde inte tolka rösten (${code}).`;
  }
}
