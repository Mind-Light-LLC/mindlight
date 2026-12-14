// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { PHIL_VOICE_PERSONA_STORAGE_KEY } from '../constants/philVoice';
import { usePhilVoicePersona } from './usePhilVoicePersona';

describe('usePhilVoicePersona', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('locks voicePersona to phil and overwrites any stored philipa values in localStorage', () => {
    const { result: first } = renderHook(() => usePhilVoicePersona());
    expect(first.current.voicePersona).toBe('phil');

    window.localStorage.setItem(PHIL_VOICE_PERSONA_STORAGE_KEY, 'philipa');
    window.localStorage.setItem('phil.voice.persona', 'philipa');

    const { result: resetHook } = renderHook(() => usePhilVoicePersona());
    expect(resetHook.current.voicePersona).toBe('phil');
    expect(window.localStorage.getItem(PHIL_VOICE_PERSONA_STORAGE_KEY)).toBe('phil');
    expect(window.localStorage.getItem('phil.voice.persona')).toBe('phil');
  });

  it('keeps voicePersona locked to phil even if setVoicePersona is called with philipa', () => {
    const { result: hookA } = renderHook(() => usePhilVoicePersona());
    const { result: hookB } = renderHook(() => usePhilVoicePersona());

    act(() => {
      hookA.current.setVoicePersona('philipa');
    });

    expect(window.localStorage.getItem(PHIL_VOICE_PERSONA_STORAGE_KEY)).toBe('phil');
    expect(hookA.current.voicePersona).toBe('phil');
    expect(hookB.current.voicePersona).toBe('phil');
  });
});
