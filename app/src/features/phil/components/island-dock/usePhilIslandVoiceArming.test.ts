import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePhilIslandVoiceArming } from './usePhilIslandVoiceArming';

// Entitlement reads WorkspaceContext; stub it (controllable per test) so the
// suite focuses on the F6 + dictation + handoff wiring.
const entitlement = vi.hoisted(() => ({ entitled: true }));
vi.mock('../../hooks/usePhilVoiceEntitlement', () => ({
  usePhilVoiceEntitlement: () => ({ voiceEntitled: entitlement.entitled }),
}));

// `isVoiceDictationEnabled` reads `import.meta.env`; mock just the flag while
// keeping the real `useVoiceDictation` primitive so the recognition path runs.
const flag = vi.hoisted(() => ({ on: true }));
vi.mock('@features/voice', async (importActual) => {
  const actual = await importActual<typeof import('@features/voice')>();
  return { ...actual, isVoiceDictationEnabled: () => flag.on };
});

const startMock = vi.fn();
const stopMock = vi.fn();
let recognition: MockSpeechRecognition | null = null;

type MockResultEvent = {
  results: ArrayLike<ArrayLike<{ transcript?: string }> & { isFinal?: boolean }>;
  resultIndex?: number;
};

class MockSpeechRecognition {
  lang = '';
  interimResults = false;
  continuous = false;
  onresult: ((event: MockResultEvent) => void) | null = null;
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

const HANDOFF_KEY = 'mindlight_phil_handoff';

const pressF6 = (target?: HTMLElement) => {
  const event = new KeyboardEvent('keydown', { key: 'F6', bubbles: true });
  if (target) target.dispatchEvent(event);
  else window.dispatchEvent(event);
};

const pressEscape = () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
};

const speakFinal = (text: string) => {
  const result = Object.assign([{ transcript: text }], { isFinal: true });
  recognition?.onresult?.({ results: [result], resultIndex: 0 });
};

const speakInterim = (text: string) => {
  const result = Object.assign([{ transcript: text }], { isFinal: false });
  recognition?.onresult?.({ results: [result], resultIndex: 0 });
};

const readHandoff = (): Record<string, unknown> | null => {
  const raw = sessionStorage.getItem(HANDOFF_KEY);
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
};

const renderArming = (overrides?: {
  open?: boolean;
  skills?: ReadonlyArray<{ name: string; label: string }>;
}) => {
  const onOpenChange = vi.fn();
  const view = renderHook(
    ({ open }: { open: boolean }) =>
      usePhilIslandVoiceArming({
        open,
        onOpenChange,
        skills: overrides?.skills ?? [],
      }),
    { initialProps: { open: overrides?.open ?? false } },
  );
  return { ...view, onOpenChange };
};

describe('usePhilIslandVoiceArming', () => {
  beforeEach(() => {
    flag.on = true;
    entitlement.entitled = true;
    startMock.mockClear();
    stopMock.mockClear();
    recognition = null;
    sessionStorage.clear();
    vi.stubGlobal('SpeechRecognition', MockSpeechRecognition);
    vi.stubGlobal('webkitSpeechRecognition', undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('registers no listener when the dictation flag is off', () => {
    flag.on = false;
    const { onOpenChange } = renderArming();
    act(() => pressF6());
    expect(startMock).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('arms on F6', () => {
    const { result } = renderArming();
    act(() => pressF6());
    expect(startMock).toHaveBeenCalledTimes(1);
    expect(result.current.isArmed).toBe(true);
  });

  it('stops on a second F6 and submits via the handoff, opening the sheet', () => {
    const { onOpenChange } = renderArming();
    act(() => pressF6());
    act(() => speakFinal('show me open grants'));
    act(() => pressF6());

    expect(readHandoff()).toEqual({ prompt: 'show me open grants', submitImmediately: true });
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it('canonicalizes a spoken skill call-out before submitting', () => {
    const { onOpenChange } = renderArming({
      skills: [{ name: 'donor_brief', label: 'Donor Brief' }],
    });
    act(() => pressF6());
    act(() => speakFinal('run donor brief now'));
    act(() => pressF6());

    expect(readHandoff()).toEqual({ prompt: 'run Donor Brief now', submitImmediately: true });
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it('cancels on Escape without submitting', () => {
    const { result, onOpenChange } = renderArming();
    act(() => pressF6());
    act(() => speakFinal('discard this'));
    act(() => pressEscape());

    expect(readHandoff()).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(result.current.isArmed).toBe(false);
  });

  it('ignores F6 when focus is in an editable target', () => {
    renderArming();
    const input = document.createElement('input');
    document.body.appendChild(input);
    act(() => pressF6(input));
    expect(startMock).not.toHaveBeenCalled();
    input.remove();
  });

  it('does not submit or open the sheet on an empty transcript', () => {
    const { onOpenChange } = renderArming();
    act(() => pressF6());
    act(() => pressF6());
    expect(readHandoff()).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('ignores F6 while the sheet is open', () => {
    renderArming({ open: true });
    act(() => pressF6());
    expect(startMock).not.toHaveBeenCalled();
  });

  it('surfaces finals plus interim text while capturing, then clears', () => {
    const { result } = renderArming();
    act(() => pressF6());
    act(() => speakFinal('add a program'));
    act(() => speakInterim('called river'));
    expect(result.current.interimTranscript).toBe('add a program called river');
    act(() => pressF6());
    expect(result.current.interimTranscript).toBe('');
  });

  it('does not start capture when the workspace is not entitled', () => {
    entitlement.entitled = false;
    const { result } = renderArming();
    act(() => pressF6());
    expect(startMock).not.toHaveBeenCalled();
    expect(result.current.isArmed).toBe(false);
    expect(result.current.available).toBe(false);
  });

  it('cancels the capture when the sheet opens while armed', () => {
    const { rerender, onOpenChange } = renderArming();
    act(() => pressF6());
    act(() => speakFinal('half a thought'));
    act(() => {
      rerender({ open: true });
    });

    expect(stopMock).toHaveBeenCalled();
    expect(readHandoff()).toBeNull();
    // The consumer opened the sheet itself; the hook must not re-raise it.
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('discards the pending transcript on unmount while armed', () => {
    const { unmount, onOpenChange } = renderArming();
    act(() => pressF6());
    act(() => speakFinal('discard on unmount'));
    unmount();

    expect(stopMock).toHaveBeenCalled();
    expect(readHandoff()).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('submits captured finals when the recognizer ends the session itself', () => {
    const { onOpenChange } = renderArming();
    act(() => pressF6());
    act(() => speakFinal('what changed this week'));
    act(() => {
      recognition?.onend?.();
    });
    expect(readHandoff()).toEqual({ prompt: 'what changed this week', submitImmediately: true });
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });
});
