import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type ChannelStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED';
type SubscribeCallback = (status: ChannelStatus, err?: Error) => void | Promise<void>;
type PostgresHandler = (payload: { new: Record<string, unknown> }) => void;

const busMocks = vi.hoisted(() => {
  const state = {
    currentStatus: 'SUBSCRIBED' as ChannelStatus,
    subscribeCallback: null as SubscribeCallback | null,
    postgresHandlers: [] as PostgresHandler[],
    removeChannelSpy: vi.fn(),
    functionsInvoke: vi.fn(async (_name: string, _body: unknown) => ({ error: null as unknown })),
    // Per-test hook to override what `from('phil_jobs').select(...).eq(...).maybeSingle()` returns.
    nextSnapshot: vi.fn(async () => ({
      data: null as Record<string, unknown> | null,
      error: null as unknown,
    })),
  };
  return state;
});

vi.mock('@lib/supabaseClient', () => {
  const makeChain = () => {
    const chain: Record<string, unknown> = {};
    chain.on = vi.fn((_type: string, _cfg: unknown, handler: PostgresHandler) => {
      busMocks.postgresHandlers.push(handler);
      return chain;
    });
    chain.subscribe = vi.fn((cb: SubscribeCallback) => {
      busMocks.subscribeCallback = cb;
      // Fire asynchronously so tests can drain microtasks deterministically.
      Promise.resolve().then(() =>
        cb(
          busMocks.currentStatus,
          busMocks.currentStatus === 'CHANNEL_ERROR' ? new Error('channel dead') : undefined,
        ),
      );
      return chain;
    });
    return chain;
  };

  const fromFactory = (table: string) => {
    const builder: Record<string, unknown> = {};
    builder.select = vi.fn(() => builder);
    builder.eq = vi.fn(() => builder);
    builder.maybeSingle = vi.fn(() => busMocks.nextSnapshot());
    builder.insert = vi.fn(() => builder);
    builder.single = vi.fn(async () => ({ data: { id: 'mock-job-id' }, error: null }));
    builder.order = vi.fn(() =>
      table === 'phil_job_stream_events'
        ? Promise.resolve({ data: [] as Record<string, unknown>[], error: null })
        : builder,
    );
    return builder;
  };

  return {
    supabase: {
      channel: vi.fn(makeChain),
      removeChannel: busMocks.removeChannelSpy,
      from: vi.fn(fromFactory),
      functions: {
        invoke: busMocks.functionsInvoke,
      },
    },
  };
});

import { subscribeInvokeAndWaitForPhilJob } from './philSupabaseJob';

/** Flush the microtask queue a few times so chained `await`s in the hook finish. */
async function drainMicrotasks(times = 8) {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

describe('subscribeInvokeAndWaitForPhilJob', () => {
  beforeEach(() => {
    busMocks.currentStatus = 'SUBSCRIBED';
    busMocks.subscribeCallback = null;
    busMocks.postgresHandlers = [];
    busMocks.removeChannelSpy.mockClear();
    busMocks.functionsInvoke.mockReset();
    busMocks.functionsInvoke.mockResolvedValue({ error: null });
    busMocks.nextSnapshot.mockReset();
    busMocks.nextSnapshot.mockResolvedValue({ data: null, error: null });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('SUBSCRIBED: invokes runner and resolves when realtime emits a completed row', async () => {
    busMocks.currentStatus = 'SUBSCRIBED';
    busMocks.nextSnapshot.mockResolvedValue({
      data: { id: 'job-1', status: 'pending', result: null },
      error: null,
    });

    const promise = subscribeInvokeAndWaitForPhilJob('job-1');
    await drainMicrotasks();

    expect(busMocks.functionsInvoke).toHaveBeenCalledWith('phil-job-runner', {
      body: { action: 'run', jobId: 'job-1' },
    });
    expect(busMocks.postgresHandlers[0]).toBeTypeOf('function');

    busMocks.postgresHandlers[0]?.({
      new: { id: 'job-1', status: 'completed', result: { version: 1, tacticalData: {} } },
    });

    await expect(promise).resolves.toMatchObject({ id: 'job-1', status: 'completed' });
    expect(busMocks.removeChannelSpy).toHaveBeenCalled();
  });

  it('CHANNEL_ERROR: does not reject; falls back to invoke + polling and resolves on polled terminal snapshot', async () => {
    busMocks.currentStatus = 'CHANNEL_ERROR';

    // First snapshot (pre-invoke) is pending; second+ (polled) is completed.
    let calls = 0;
    busMocks.nextSnapshot.mockImplementation(async () => {
      calls += 1;
      if (calls === 1) {
        return { data: { id: 'job-2', status: 'pending', result: null }, error: null };
      }
      return {
        data: {
          id: 'job-2',
          status: 'completed',
          result: { version: 1, tacticalData: { ok: true } },
        },
        error: null,
      };
    });

    vi.useFakeTimers({ shouldAdvanceTime: true });

    const promise = subscribeInvokeAndWaitForPhilJob('job-2');
    await drainMicrotasks();

    expect(busMocks.functionsInvoke).toHaveBeenCalledWith('phil-job-runner', {
      body: { action: 'run', jobId: 'job-2' },
    });
    expect(busMocks.removeChannelSpy).toHaveBeenCalled();

    // Advance the poll interval (POLL_MS = 2000ms) twice to let the polled snapshot resolve.
    await vi.advanceTimersByTimeAsync(2_100);
    await drainMicrotasks();

    await expect(promise).resolves.toMatchObject({
      id: 'job-2',
      status: 'completed',
      result: { version: 1, tacticalData: { ok: true } },
    });
  });

  it('TIMED_OUT: same fallback behavior as CHANNEL_ERROR', async () => {
    busMocks.currentStatus = 'TIMED_OUT';

    let calls = 0;
    busMocks.nextSnapshot.mockImplementation(async () => {
      calls += 1;
      if (calls === 1) {
        return { data: { id: 'job-3', status: 'processing', result: null }, error: null };
      }
      return {
        data: { id: 'job-3', status: 'failed', result: { version: 1, errorMessage: 'boom' } },
        error: null,
      };
    });

    vi.useFakeTimers({ shouldAdvanceTime: true });

    const promise = subscribeInvokeAndWaitForPhilJob('job-3');
    await drainMicrotasks();
    expect(busMocks.functionsInvoke).toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2_100);
    await drainMicrotasks();

    await expect(promise).resolves.toMatchObject({ id: 'job-3', status: 'failed' });
  });
});
