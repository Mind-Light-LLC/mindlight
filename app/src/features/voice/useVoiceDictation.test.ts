import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useVoiceDictation } from './useVoiceDictation';

type ResultEvent = { results: ArrayLike<ArrayLike<{ transcript?: string }>> };

class FakeRecognition {
  lang = '';
  interimResults = false;
  continuous = false;
  onresult: ((event: ResultEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn(() => {
    this.onend?.();
  });
  static last: FakeRecognition | null = null;
  constructor() {
    FakeRecognition.last = this;
  }
}

const setCtor = (ctor: unknown): void => {
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  w.SpeechRecognition = ctor;
  w.webkitSpeechRecognition = ctor;
};

describe('useVoiceDictation', () => {
  beforeEach(() => {
    FakeRecognition.last = null;
    setCtor(FakeRecognition);
  });
  afterEach(() => {
    setCtor(undefined);
  });

  it('reports speech support from the ctor presence', () => {
    const { result } = renderHook(() => useVoiceDictation(vi.fn()));
    expect(result.current.speechSupported).toBe(true);
  });

  it('starts listening and appends the recognized transcript', () => {
    const append = vi.fn();
    const { result } = renderHook(() => useVoiceDictation(append));

    act(() => result.current.toggleListening());
    expect(result.current.isListening).toBe(true);
    expect(FakeRecognition.last?.start).toHaveBeenCalled();

    act(() => {
      FakeRecognition.last?.onresult?.({ results: [[{ transcript: 'hello world' }]] });
    });
    expect(append).toHaveBeenCalledWith('hello world');
  });

  it('stops on a second toggle', () => {
    const { result } = renderHook(() => useVoiceDictation(vi.fn()));
    act(() => result.current.toggleListening());
    act(() => result.current.toggleListening());
    expect(result.current.isListening).toBe(false);
  });

  it('fires onBlocked instead of starting when not enabled', () => {
    const onBlocked = vi.fn();
    const { result } = renderHook(() => useVoiceDictation(vi.fn(), { enabled: false, onBlocked }));
    act(() => result.current.toggleListening());
    expect(onBlocked).toHaveBeenCalledTimes(1);
    expect(result.current.isListening).toBe(false);
  });

  it('fires onUnsupported when no recognition ctor exists', () => {
    setCtor(undefined);
    const onUnsupported = vi.fn();
    const { result } = renderHook(() => useVoiceDictation(vi.fn(), { onUnsupported }));
    expect(result.current.speechSupported).toBe(false);
    act(() => result.current.toggleListening());
    expect(onUnsupported).toHaveBeenCalledTimes(1);
  });

  it('does not start when disabled', () => {
    const { result } = renderHook(() => useVoiceDictation(vi.fn(), { disabled: true }));
    act(() => result.current.toggleListening());
    expect(result.current.isListening).toBe(false);
  });

  it('keeps single-shot finals-only mode by default (regression guard)', () => {
    const { result } = renderHook(() => useVoiceDictation(vi.fn()));
    act(() => result.current.toggleListening());
    expect(FakeRecognition.last?.interimResults).toBe(false);
    expect(FakeRecognition.last?.continuous).toBe(false);
  });

  it('routes finals to the transcript and non-finals to onInterimTranscript in enhanced mode', () => {
    const append = vi.fn();
    const onInterimTranscript = vi.fn();
    const { result } = renderHook(() =>
      useVoiceDictation(append, { interimResults: true, continuous: true, onInterimTranscript }),
    );
    act(() => result.current.toggleListening());
    expect(FakeRecognition.last?.interimResults).toBe(true);
    expect(FakeRecognition.last?.continuous).toBe(true);

    const interimChunk = Object.assign([{ transcript: 'add a pro' }], { isFinal: false });
    act(() => {
      FakeRecognition.last?.onresult?.({ results: [interimChunk], resultIndex: 0 });
    });
    expect(append).not.toHaveBeenCalled();
    expect(onInterimTranscript).toHaveBeenLastCalledWith('add a pro');

    const finalChunk = Object.assign([{ transcript: 'add a program' }], { isFinal: true });
    act(() => {
      FakeRecognition.last?.onresult?.({ results: [finalChunk], resultIndex: 0 });
    });
    expect(append).toHaveBeenCalledWith('add a program');
    // The event that finalizes a chunk empties the interim string.
    expect(onInterimTranscript).toHaveBeenLastCalledWith('');
  });
});
