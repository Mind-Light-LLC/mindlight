import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePhilVoiceCommand } from './usePhilVoiceCommand';

// Entitlement reads WorkspaceContext; stub it to "entitled" so tests focus on
// the chord + dictation + auto-send wiring.
vi.mock('./usePhilVoiceEntitlement', () => ({
  usePhilVoiceEntitlement: () => ({ voiceEntitled: true }),
}));

// `isVoiceDictationEnabled` reads `import.meta.env`, which vi.stubEnv cannot
// reach here; mock just that flag (toggled per test) while keeping the real
// `useVoiceDictation` primitive so the SpeechRecognition path runs for real.
const flag = vi.hoisted(() => ({ on: true }));
vi.mock('@features/voice', async (importActual) => {
  const actual = await importActual<typeof import('@features/voice')>();
  return { ...actual, isVoiceDictationEnabled: () => flag.on };
});

const startMock = vi.fn();
const stopMock = vi.fn();
let recognition: MockSpeechRecognition | null = null;

class MockSpeechRecognition {
  lang = '';
  interimResults = false;
  continuous = false;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null =
    null;
  onerror: (() => void) | null = null;
  onend: (() => void) | null = null;
  constructor() {
    recognition = this;
  }
  start = () => {
    startMock();
  };
  stop = () => {
    stopMock();
    this.onend?.();
  };
}

function pressChord() {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: ';', metaKey: true }));
}

const canvasContextRef = { current: null };

describe('usePhilVoiceCommand', () => {
  beforeEach(() => {
    flag.on = true;
    startMock.mockClear();
    stopMock.mockClear();
    recognition = null;
    vi.stubGlobal('SpeechRecognition', MockSpeechRecognition);
    vi.stubGlobal('webkitSpeechRecognition', undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('ignores the chord when the dictation flag is off', () => {
    flag.on = false;
    const handleSend = vi.fn();
    renderHook(() => usePhilVoiceCommand({ handleSend, canvasContextRef }));
    act(() => {
      pressChord();
    });
    expect(startMock).not.toHaveBeenCalled();
  });

  it('starts dictation when the chord is pressed', () => {
    const handleSend = vi.fn();
    renderHook(() => usePhilVoiceCommand({ handleSend, canvasContextRef }));
    act(() => {
      pressChord();
    });
    expect(startMock).toHaveBeenCalledTimes(1);
  });

  it('auto-submits the transcript through handleSend when capture ends', () => {
    const handleSend = vi.fn();
    renderHook(() => usePhilVoiceCommand({ handleSend, canvasContextRef }));

    act(() => {
      pressChord();
    });
    act(() => {
      recognition?.onresult?.({ results: [[{ transcript: 'go to grants' }]] });
    });
    act(() => {
      recognition?.onend?.();
    });

    expect(handleSend).toHaveBeenCalledTimes(1);
    expect(handleSend).toHaveBeenCalledWith(
      expect.objectContaining({ promptOverride: 'go to grants' }),
    );
  });

  it('does not submit an empty transcript', () => {
    const handleSend = vi.fn();
    renderHook(() => usePhilVoiceCommand({ handleSend, canvasContextRef }));
    act(() => {
      pressChord();
    });
    act(() => {
      recognition?.onend?.();
    });
    expect(handleSend).not.toHaveBeenCalled();
  });
});
