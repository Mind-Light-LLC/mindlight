import React from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The fallback poll is bounded and Realtime-first (#598 slice B).
 *
 * Before: the interval started at mount and ran for the whole turn beside a
 * working Realtime channel, so every in-flight turn cost a read every 2.6 s
 * whether or not Realtime delivered. These tests pin the new shape by counting
 * reads: one at mount, none until the silence window closes, a stop the moment
 * Realtime speaks, a hard cap, and a clean unmount.
 */

type Handler = (payload: { new: Record<string, unknown> | null }) => void;

const mocks = vi.hoisted(() => ({
  reads: 0,
  handlers: [] as Handler[],
  removeChannel: vi.fn(),
}));

vi.mock('@lib/supabaseClient', () => {
  const chain = (): Record<string, unknown> => {
    const self: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'limit']) self[m] = () => chain();
    self.maybeSingle = () => {
      mocks.reads += 1;
      return Promise.resolve({ data: null, error: null });
    };
    return self;
  };
  const channel = (topic: string) => {
    const ch = {
      topic,
      bindings: {} as Record<string, unknown[]>,
      on(type: string, ...rest: unknown[]) {
        (ch.bindings[type] ??= []).push(rest);
        const handler = rest[rest.length - 1];
        if (typeof handler === 'function') mocks.handlers.push(handler as Handler);
        return ch;
      },
      subscribe(cb?: (status: string) => void) {
        cb?.('SUBSCRIBED');
        return ch;
      },
      track: () => Promise.resolve(),
      send: () => Promise.resolve(),
      presenceState: () => ({}),
    };
    return ch;
  };
  return {
    supabase: {
      channel,
      removeChannel: mocks.removeChannel,
      from: () => chain(),
      rpc: () => chain(),
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
    },
    isSupabaseConfigured: () => true,
  };
});

import { resetRealtimeCensus } from '@lib/realtime';
import {
  MAX_FALLBACK_POLLS,
  POLL_MS,
  REALTIME_SILENCE_MS,
  usePhilAssistantRunProgress,
} from './usePhilAssistantRunProgress';

const SET_THINKING = () => {};

const Turn = ({
  enabled,
  conversationId = 'conv-1',
}: {
  enabled: boolean;
  conversationId?: string;
}) => {
  usePhilAssistantRunProgress({ conversationId, enabled, setThinkingState: SET_THINKING });
  return null;
};

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe('usePhilAssistantRunProgress fallback polling', () => {
  beforeEach(() => {
    mocks.reads = 0;
    mocks.handlers.length = 0;
    mocks.removeChannel.mockClear();
    resetRealtimeCensus();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetRealtimeCensus();
  });

  it('reads once at mount and not again until the Realtime silence window closes', async () => {
    render(<Turn enabled />);
    await advance(0);
    expect(mocks.reads).toBe(1);

    await advance(REALTIME_SILENCE_MS - 1);
    expect(mocks.reads).toBe(1);

    await advance(1 + POLL_MS);
    expect(mocks.reads).toBe(2);
  });

  it('stops polling the moment Realtime delivers, and never restarts', async () => {
    render(<Turn enabled />);
    await advance(REALTIME_SILENCE_MS + POLL_MS);
    expect(mocks.reads).toBe(2);
    expect(mocks.handlers).toHaveLength(1);

    act(() => {
      mocks.handlers[0]({ new: { run_status: 'running', metadata: {} } });
    });
    await advance(POLL_MS * 5);
    expect(mocks.reads).toBe(2);
  });

  it('never exceeds the cap even when Realtime stays silent', async () => {
    render(<Turn enabled />);
    await advance(REALTIME_SILENCE_MS + POLL_MS * (MAX_FALLBACK_POLLS + 10));
    expect(mocks.reads).toBe(MAX_FALLBACK_POLLS);
  });

  it('does not start polling if Realtime spoke before the silence window closed', async () => {
    render(<Turn enabled />);
    await advance(0);
    act(() => {
      mocks.handlers[0]({ new: { run_status: 'running', metadata: {} } });
    });
    await advance(REALTIME_SILENCE_MS + POLL_MS * 3);
    expect(mocks.reads).toBe(1);
  });

  it('clears the timers and the channel when the turn ends or the conversation changes', async () => {
    const view = render(<Turn enabled />);
    await advance(REALTIME_SILENCE_MS + POLL_MS);
    expect(mocks.reads).toBe(2);

    view.rerender(<Turn enabled={false} />);
    expect(mocks.removeChannel).toHaveBeenCalledTimes(1);
    await advance(POLL_MS * 3);
    expect(mocks.reads).toBe(2);

    view.rerender(<Turn enabled conversationId="conv-2" />);
    await advance(0);
    expect(mocks.reads).toBe(3);
    view.unmount();
    expect(mocks.removeChannel).toHaveBeenCalledTimes(2);
    await advance(REALTIME_SILENCE_MS + POLL_MS * 3);
    expect(mocks.reads).toBe(3);
  });
});
