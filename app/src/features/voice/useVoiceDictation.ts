import { useCallback, useEffect, useRef, useState } from 'react';

/** Narrow Web Speech API surface (DOM typings vary by TS lib config). */
type SpeechRecognitionResultChunk = ArrayLike<{ transcript?: string }> & { isFinal?: boolean };

type SpeechRecognitionResultEvent = {
  results: ArrayLike<SpeechRecognitionResultChunk>;
  /** First result index this event covers; present in real browsers, optional in mocks. */
  resultIndex?: number;
};

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const getSpeechRecognitionCtor = (): SpeechRecognitionCtor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as Window &
    typeof globalThis & {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export type UseVoiceDictationOptions = {
  /** Hard disable: never starts, and stops any in-flight session. */
  disabled?: boolean;
  /** When false, toggling does not start recognition; `onBlocked` fires instead. */
  enabled?: boolean;
  /** Fired when toggled while not `enabled` (e.g. a tier teaser). */
  onBlocked?: () => void;
  /** Fired when enabled but the browser lacks Web Speech support. */
  onUnsupported?: () => void;
  /** Recognition language. Defaults to 'en-US'. */
  lang?: string;
  /** Surface non-final results via `onInterimTranscript`. Default false (current behavior). */
  interimResults?: boolean;
  /** Keep the session open across pauses. Default false (current behavior). */
  continuous?: boolean;
  /** Live non-final text; only fires when `interimResults` is on. Empties when a final lands. */
  onInterimTranscript?: (text: string) => void;
};

export type VoiceDictationApi = {
  isListening: boolean;
  speechSupported: boolean;
  toggleListening: () => void;
  start: () => void;
  stopListening: () => void;
};

/**
 * Reusable hold-to-talk dictation built on the browser Web Speech API. Emits the
 * recognized transcript to `appendTranscript`; the host decides where it lands.
 * This is the canonical primitive behind the Phil composer mic and the
 * form / map-search dictation affordance
 * (docs/engineering/VOICE_INTEGRATION_PLAN.md sec 2A / 4.2).
 *
 * Web Speech runs client-side with no API key, but support is uneven (Safari
 * partial, Firefox off), so `speechSupported` gates the UI. An OpenAI
 * transcription relay can later back the same surface (plan sec 3.1) without
 * changing this hook's contract.
 */
export const useVoiceDictation = (
  appendTranscript: (text: string) => void,
  {
    disabled = false,
    enabled = true,
    onBlocked,
    onUnsupported,
    lang = 'en-US',
    interimResults = false,
    continuous = false,
    onInterimTranscript,
  }: UseVoiceDictationOptions = {},
): VoiceDictationApi => {
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const stop = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    recognitionRef.current = null;
    setIsListening(false);
  }, []);

  useEffect(() => {
    if (disabled && isListening) stop();
  }, [disabled, isListening, stop]);

  useEffect(() => () => stop(), [stop]);

  const start = useCallback(() => {
    if (!enabled) {
      onBlocked?.();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      onUnsupported?.();
      return;
    }
    if (disabled) return;

    try {
      stop();
      const recognition = new Ctor();
      recognition.lang = lang;
      recognition.interimResults = interimResults;
      recognition.continuous = continuous;

      recognition.onresult = (event: SpeechRecognitionResultEvent) => {
        if (!interimResults && !continuous) {
          const chunk = Array.from(event.results)
            .map((r) => r[0]?.transcript ?? '')
            .join(' ')
            .trim();
          if (chunk) appendTranscript(chunk);
          return;
        }
        // Enhanced mode: walk from `resultIndex`, routing finals to the
        // transcript and non-finals to the live interim callback. The interim
        // string naturally empties on the event that finalizes a chunk.
        const startIndex = typeof event.resultIndex === 'number' ? event.resultIndex : 0;
        let interim = '';
        for (let i = startIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = (result?.[0]?.transcript ?? '').trim();
          if (!text) continue;
          if (result.isFinal) appendTranscript(text);
          else interim = interim ? `${interim} ${text}` : text;
        }
        if (interimResults) onInterimTranscript?.(interim);
      };

      recognition.onerror = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      recognitionRef.current = null;
    }
  }, [
    appendTranscript,
    continuous,
    disabled,
    enabled,
    interimResults,
    lang,
    onBlocked,
    onInterimTranscript,
    onUnsupported,
    stop,
  ]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stop();
      return;
    }
    if (disabled) return;
    start();
  }, [disabled, isListening, start, stop]);

  return {
    isListening,
    speechSupported: Boolean(getSpeechRecognitionCtor()),
    toggleListening,
    start,
    stopListening: stop,
  };
};
