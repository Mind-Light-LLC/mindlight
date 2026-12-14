import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { reportPhilOperationalIssue } from '@lib/monitoring';
import {
  classifyPhilSaveError,
  saveWithOneRetry,
  usePhilConversationSaveGuard,
  type PhilPersistMessagesFn,
} from './usePhilConversationSaveGuard';

vi.mock('@lib/monitoring', () => ({ reportPhilOperationalIssue: vi.fn() }));

const ok = { error: null };
const fail = { error: new Error('Failed to fetch') };
const messages = [{ role: 'user', content: 'private donor note' }];
const messagesA = [{ role: 'user', content: 'm1' }];
const messagesAB = [
  { role: 'user', content: 'm1' },
  { role: 'assistant', content: 'm2' },
];

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

type PersistResult = { error: Error | null };
type RawPersistCall = { messages: unknown[]; resolve: (value: PersistResult) => void };

const makeControllableRaw = () => {
  const rawCalls: RawPersistCall[] = [];
  const raw = vi.fn<PhilPersistMessagesFn>(async (msgs) => {
    const d = deferred<PersistResult>();
    rawCalls.push({ messages: msgs, resolve: d.resolve });
    return d.promise;
  });
  return { raw, rawCalls };
};

describe('saveWithOneRetry', () => {
  it('does not retry a save that succeeds', async () => {
    const save = vi.fn().mockResolvedValue(ok);
    await expect(saveWithOneRetry(save, 0)).resolves.toEqual({ error: null, attempts: 1 });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('retries once and reports success when the second try works', async () => {
    const save = vi.fn().mockResolvedValueOnce(fail).mockResolvedValueOnce(ok);
    await expect(saveWithOneRetry(save, 0)).resolves.toEqual({ error: null, attempts: 2 });
  });

  it('treats a thrown save as a failure, not a crash', async () => {
    const save = vi.fn().mockRejectedValue(new Error('boom'));
    const result = await saveWithOneRetry(save, 0);
    expect(result.attempts).toBe(2);
    expect(result.error?.message).toBe('boom');
  });
});

describe('usePhilConversationSaveGuard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('retries, then shows a visible failure and reports it without message content', async () => {
    const raw = vi.fn<PhilPersistMessagesFn>().mockResolvedValue(fail);
    const { result } = renderHook(() => usePhilConversationSaveGuard(raw, { retryDelayMs: 0 }));

    await act(async () => {
      await result.current.persistMessages(messages, 'conv-1', null, {});
    });

    expect(raw).toHaveBeenCalledTimes(2);
    expect(result.current.saveFailure).toEqual({ conversationId: 'conv-1' });
    expect(reportPhilOperationalIssue).toHaveBeenCalledTimes(1);
    const [title, context] = vi.mocked(reportPhilOperationalIssue).mock.calls[0];
    expect(title).toBe('phil_conversation_save_failed');
    expect(context).toEqual({ conversationId: 'conv-1', attempts: 2, errorKind: 'network' });
    expect(JSON.stringify(context)).not.toContain('private donor note');
  });

  it('Retry re-sends the last snapshot and clears the failure on success', async () => {
    const raw = vi
      .fn<PhilPersistMessagesFn>()
      .mockResolvedValueOnce(fail)
      .mockResolvedValueOnce(fail)
      .mockResolvedValueOnce(ok);
    const { result } = renderHook(() => usePhilConversationSaveGuard(raw, { retryDelayMs: 0 }));

    await act(async () => {
      await result.current.persistMessages(messages, 'conv-1', 'Title', { modeKey: 'phil' });
    });
    expect(result.current.saveFailure).not.toBeNull();

    await act(async () => {
      await result.current.retryConversationSave();
    });

    expect(raw).toHaveBeenLastCalledWith(messages, 'conv-1', 'Title', { modeKey: 'phil' });
    expect(result.current.saveFailure).toBeNull();
  });

  it('does not show a failure when the first try fails and the retry succeeds', async () => {
    const raw = vi.fn<PhilPersistMessagesFn>().mockResolvedValueOnce(fail).mockResolvedValue(ok);
    const { result } = renderHook(() => usePhilConversationSaveGuard(raw, { retryDelayMs: 0 }));

    await act(async () => {
      await result.current.persistMessages(messages, 'conv-1', null);
    });

    expect(result.current.saveFailure).toBeNull();
    expect(reportPhilOperationalIssue).not.toHaveBeenCalled();
  });

  it('passes saves with no conversation straight through', async () => {
    const raw = vi.fn<PhilPersistMessagesFn>().mockResolvedValue(ok);
    const { result } = renderHook(() => usePhilConversationSaveGuard(raw, { retryDelayMs: 0 }));
    await act(async () => {
      await result.current.persistMessages(messages, null, null);
    });
    expect(raw).toHaveBeenCalledTimes(1);
    expect(result.current.saveFailure).toBeNull();
  });

  it('retry is a no-op when there is no recorded failure', async () => {
    const raw = vi.fn<PhilPersistMessagesFn>().mockResolvedValue(ok);
    const { result } = renderHook(() => usePhilConversationSaveGuard(raw, { retryDelayMs: 0 }));
    await act(async () => {
      await result.current.retryConversationSave();
    });
    expect(raw).not.toHaveBeenCalled();
    expect(result.current.saveFailure).toBeNull();
  });

  it('a newer save that succeeds while a failure is shown clears it; a later retry no-ops', async () => {
    const raw = vi
      .fn<PhilPersistMessagesFn>()
      .mockResolvedValueOnce(fail)
      .mockResolvedValueOnce(fail)
      .mockResolvedValueOnce(ok);
    const { result } = renderHook(() => usePhilConversationSaveGuard(raw, { retryDelayMs: 0 }));

    await act(async () => {
      await result.current.persistMessages(messagesA, 'conv-1', null, {});
    });
    expect(result.current.saveFailure).toEqual({ conversationId: 'conv-1' });
    expect(reportPhilOperationalIssue).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.persistMessages(messagesAB, 'conv-1', null, {});
    });
    expect(result.current.saveFailure).toBeNull();
    expect(reportPhilOperationalIssue).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.retryConversationSave();
    });
    expect(raw).toHaveBeenCalledTimes(3);
  });

  it('retry replays the newest captured snapshot, not the failure-time snapshot', async () => {
    const raw = vi
      .fn<PhilPersistMessagesFn>()
      .mockResolvedValueOnce(fail)
      .mockResolvedValueOnce(fail)
      .mockResolvedValueOnce(fail)
      .mockResolvedValueOnce(fail)
      .mockResolvedValueOnce(ok);
    const { result } = renderHook(() => usePhilConversationSaveGuard(raw, { retryDelayMs: 0 }));

    await act(async () => {
      await result.current.persistMessages(messagesA, 'conv-1', null, {});
    });
    expect(result.current.saveFailure).toEqual({ conversationId: 'conv-1' });
    expect(reportPhilOperationalIssue).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.persistMessages(messagesAB, 'conv-1', null, {});
    });
    expect(result.current.saveFailure).toEqual({ conversationId: 'conv-1' });
    expect(reportPhilOperationalIssue).toHaveBeenCalledTimes(2);

    await act(async () => {
      await result.current.retryConversationSave();
    });
    expect(raw.mock.calls[raw.mock.calls.length - 1][0]).toBe(messagesAB);
    expect(result.current.saveFailure).toBeNull();
    expect(reportPhilOperationalIssue).toHaveBeenCalledTimes(2);
  });

  describe('save interleaving / supersede ordering', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('does not overtake a newer save when a retry fires a stale snapshot during its in-flight window', async () => {
      const { raw, rawCalls } = makeControllableRaw();
      const { result } = renderHook(() =>
        usePhilConversationSaveGuard(raw, { retryDelayMs: 1000 }),
      );

      let step1!: Promise<PersistResult>;
      await act(async () => {
        step1 = result.current.persistMessages(messagesA, 'conv-1', null, {});
      });
      expect(rawCalls).toHaveLength(1);
      await act(async () => {
        rawCalls[0].resolve(fail);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(rawCalls).toHaveLength(2);
      await act(async () => {
        rawCalls[1].resolve(fail);
      });
      await act(async () => {
        await step1;
      });
      expect(result.current.saveFailure).toEqual({ conversationId: 'conv-1' });
      expect(reportPhilOperationalIssue).toHaveBeenCalledTimes(1);

      let retry!: Promise<PersistResult>;
      await act(async () => {
        retry = result.current.retryConversationSave();
      });
      expect(rawCalls[2].messages).toBe(messagesA);
      await act(async () => {
        rawCalls[2].resolve(fail);
      });

      let autosave!: Promise<PersistResult>;
      await act(async () => {
        autosave = result.current.persistMessages(messagesAB, 'conv-1', null, {});
      });
      expect(rawCalls[3].messages).toBe(messagesAB);
      await act(async () => {
        rawCalls[3].resolve(ok);
      });
      await act(async () => {
        await autosave;
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      await act(async () => {
        for (let i = 4; i < rawCalls.length; i++) rawCalls[i].resolve(ok);
      });
      await act(async () => {
        await retry;
      });

      expect(raw).toHaveBeenCalledTimes(4);
      expect(raw.mock.calls[raw.mock.calls.length - 1][0]).toBe(messagesAB);
      expect(rawCalls[rawCalls.length - 1].messages).toBe(messagesAB);
      expect(result.current.saveFailure).toBeNull();
      expect(reportPhilOperationalIssue).toHaveBeenCalledTimes(1);
    });

    it('suppresses a superseded save retry attempt when a newer save has started', async () => {
      const { raw, rawCalls } = makeControllableRaw();
      const { result } = renderHook(() =>
        usePhilConversationSaveGuard(raw, { retryDelayMs: 1000 }),
      );

      let saveA!: Promise<PersistResult>;
      await act(async () => {
        saveA = result.current.persistMessages(messagesA, 'conv-1', null, {});
      });
      expect(raw).toHaveBeenCalledTimes(1);
      await act(async () => {
        rawCalls[0].resolve(fail);
      });

      let saveB!: Promise<PersistResult>;
      await act(async () => {
        saveB = result.current.persistMessages(messagesAB, 'conv-1', null, {});
      });
      expect(raw).toHaveBeenCalledTimes(2);
      expect(rawCalls[1].messages).toBe(messagesAB);
      await act(async () => {
        rawCalls[1].resolve(ok);
      });
      await act(async () => {
        await saveB;
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      await act(async () => {
        for (let i = 2; i < rawCalls.length; i++) rawCalls[i].resolve(ok);
      });
      await act(async () => {
        await saveA;
      });

      expect(raw).toHaveBeenCalledTimes(2);
      expect(raw.mock.calls[raw.mock.calls.length - 1][0]).toBe(messagesAB);
      expect(result.current.saveFailure).toBeNull();
      expect(reportPhilOperationalIssue).not.toHaveBeenCalled();
    });

    it('only the newest save reports a failure; a superseded save stays silent', async () => {
      const { raw, rawCalls } = makeControllableRaw();
      const { result } = renderHook(() =>
        usePhilConversationSaveGuard(raw, { retryDelayMs: 1000 }),
      );

      let saveA!: Promise<PersistResult>;
      await act(async () => {
        saveA = result.current.persistMessages(messagesA, 'conv-1', null, {});
      });
      await act(async () => {
        rawCalls[0].resolve(fail);
      });

      let saveB!: Promise<PersistResult>;
      await act(async () => {
        saveB = result.current.persistMessages(messagesAB, 'conv-1', null, {});
      });
      await act(async () => {
        rawCalls[1].resolve(fail);
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      await act(async () => {
        for (let i = 2; i < rawCalls.length; i++) rawCalls[i].resolve(fail);
      });
      await act(async () => {
        await saveA;
        await saveB;
      });

      expect(raw).toHaveBeenCalledTimes(3);
      expect(rawCalls[2].messages).toBe(messagesAB);
      expect(raw.mock.calls[raw.mock.calls.length - 1][0]).toBe(messagesAB);
      expect(reportPhilOperationalIssue).toHaveBeenCalledTimes(1);
      expect(result.current.saveFailure).toEqual({ conversationId: 'conv-1' });
    });
  });
});

describe('classifyPhilSaveError', () => {
  it('maps errors to coarse kinds', () => {
    expect(classifyPhilSaveError(new Error('Not signed in'))).toBe('auth');
    expect(classifyPhilSaveError(new Error('Failed to fetch'))).toBe('network');
    expect(classifyPhilSaveError(new Error('permission denied'))).toBe('refused');
  });
});
