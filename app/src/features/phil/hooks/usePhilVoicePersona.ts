import { useCallback, useEffect } from 'react';
import { PHIL_VOICE_PERSONA_STORAGE_KEY } from '../constants/philVoice';
import type { VoicePersona } from '../voice/voiceProtocol';

const PERSONA_CHANGE_EVENT = 'ml-phil-voice-persona-change';
const LEGACY_DOT_PERSONA_STORAGE_KEY = 'phil.voice.persona';

function normalizeStoredVoicePersona(): 'phil' {
  if (typeof window === 'undefined') return 'phil';
  for (const key of [PHIL_VOICE_PERSONA_STORAGE_KEY, LEGACY_DOT_PERSONA_STORAGE_KEY]) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null && raw !== 'phil') {
        window.localStorage.setItem(key, 'phil');
      }
    } catch {
      /* ignore storage errors */
    }
  }
  return 'phil';
}

export function usePhilVoicePersona(): {
  voicePersona: VoicePersona;
  setVoicePersona: (next: VoicePersona) => void;
} {
  normalizeStoredVoicePersona();

  useEffect(() => {
    normalizeStoredVoicePersona();
  }, []);

  const setVoicePersona = useCallback((_next: VoicePersona) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(PHIL_VOICE_PERSONA_STORAGE_KEY, 'phil');
      if (window.localStorage.getItem(LEGACY_DOT_PERSONA_STORAGE_KEY) !== null) {
        window.localStorage.setItem(LEGACY_DOT_PERSONA_STORAGE_KEY, 'phil');
      }
    } catch {
      /* ignore storage errors */
    }
    window.dispatchEvent(new CustomEvent(PERSONA_CHANGE_EVENT, { detail: 'phil' }));
  }, []);

  return { voicePersona: 'phil', setVoicePersona };
}
