import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePhilVoiceInput } from './usePhilVoiceInput';

const startMock = vi.fn();
const stopMock = vi.fn();

class MockSpeechRecognition {
  lang = '';
  interimResults = false;
  continuous = false;
  onresult: ((event: Event) => void) | null = null;
  onerror: (() => void) | null = null;
  onend: (() => void) | null = null;
  start = startMock;
  stop = stopMock;
}

describe('usePhilVoiceInput', () => {
  beforeEach(() => {
    startMock.mockClear();
    stopMock.mockClear();
    vi.stubGlobal('SpeechRecognition', MockSpeechRecognition);
    vi.stubGlobal('webkitSpeechRecognition', undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('calls onTeaserAttempt when voice is not entitled', () => {
    const onTeaserAttempt = vi.fn();
    const append = vi.fn();
    const { result } = renderHook(() =>
      usePhilVoiceInput(append, {
        voiceEntitled: false,
        onTeaserAttempt,
      }),
    );
    act(() => {
      result.current.toggleListening();
    });
    expect(onTeaserAttempt).toHaveBeenCalledTimes(1);
    expect(startMock).not.toHaveBeenCalled();
  });

  it('starts recognition when entitled and API exists', () => {
    const append = vi.fn();
    const { result } = renderHook(() =>
      usePhilVoiceInput(append, {
        voiceEntitled: true,
      }),
    );
    act(() => {
      result.current.toggleListening();
    });
    expect(startMock).toHaveBeenCalledTimes(1);
  });

  it('calls onUnsupportedBrowser when Speech Recognition is unavailable', () => {
    vi.unstubAllGlobals();
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', undefined);
    const onUnsupportedBrowser = vi.fn();
    const append = vi.fn();
    const { result } = renderHook(() =>
      usePhilVoiceInput(append, {
        voiceEntitled: true,
        onUnsupportedBrowser,
      }),
    );
    act(() => {
      result.current.toggleListening();
    });
    expect(onUnsupportedBrowser).toHaveBeenCalledTimes(1);
  });
});
