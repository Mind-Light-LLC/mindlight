import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhilAgentTask } from '@api';

const listMock = vi.hoisted(() => vi.fn());
const getMock = vi.hoisted(() => vi.fn());
const requestStopMock = vi.hoisted(() => vi.fn());
const realtime = vi.hoisted(() => ({
  opened: [] as string[],
  closed: 0,
  handler: null as null | (() => void),
}));

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  agentTasksApi: { list: listMock, get: getMock, requestStop: requestStopMock },
}));
vi.mock('@lib/realtime', () => ({
  openRealtimeChannel: (name: string) => {
    realtime.opened.push(name);
    const channel = {
      on: (_event: string, _filter: unknown, handler: () => void) => {
        realtime.handler = handler;
        return channel;
      },
      subscribe: () => channel,
    };
    return channel;
  },
  closeRealtimeChannel: () => {
    realtime.closed += 1;
  },
}));

import {
  AGENT_TASK_FAST_POLL_MS,
  subscribeToAgentTaskChanges,
  useAgentTask,
  useAgentTasks,
} from './useAgentTasks';

function task(over: Partial<PhilAgentTask> = {}): PhilAgentTask {
  return {
    id: 't-1',
    threadId: null,
    title: 'Draft reports',
    kind: 'grant_reports',
    status: 'running',
    stepsTotal: 3,
    stepsDone: 1,
    etaSeconds: null,
    notifyChannels: ['inbox'],
    resultSummary: null,
    needsReviewCount: 0,
    stopRequestedAt: null,
    startedAt: '2026-12-09T18:00:00.000Z',
    finishedAt: null,
    createdAt: '2026-12-09T18:00:00.000Z',
    updatedAt: '2026-12-09T18:05:00.000Z',
    ...over,
  };
}

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe('useAgentTasks', () => {
  beforeEach(() => {
    listMock.mockReset();
    getMock.mockReset();
    requestStopMock.mockReset();
    realtime.opened = [];
    realtime.closed = 0;
    realtime.handler = null;
  });
  afterEach(() => vi.useRealTimers());

  it('reads nothing and opens no channel when off', () => {
    const { result } = renderHook(() => useAgentTasks('np-1', false), { wrapper: wrapper() });
    expect(result.current.tasks).toEqual([]);
    expect(result.current.loading).toBe(false);
    expect(listMock).not.toHaveBeenCalled();
    expect(realtime.opened).toEqual([]);
  });

  it('lists the org tasks, splits the active ones and listens on one channel', async () => {
    listMock.mockResolvedValue({
      data: [task(), task({ id: 't-2', status: 'done' })],
      error: null,
    });
    const { result } = renderHook(() => useAgentTasks('np-1', true), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.tasks).toHaveLength(2));
    expect(listMock).toHaveBeenCalledWith('np-1');
    expect(result.current.activeTasks.map((t) => t.id)).toEqual(['t-1']);
    expect(realtime.opened).toEqual(['agent-tasks:np-1']);

    act(() => realtime.handler?.());
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2));
  });

  it('polls while a task runs and stops polling once all are finished', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    listMock.mockResolvedValue({ data: [task()], error: null });
    renderHook(() => useAgentTasks('np-1', true), { wrapper: wrapper() });
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(1));

    listMock.mockResolvedValue({ data: [task({ status: 'done' })], error: null });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AGENT_TASK_FAST_POLL_MS + 50);
    });
    expect(listMock).toHaveBeenCalledTimes(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AGENT_TASK_FAST_POLL_MS * 3);
    });
    expect(listMock).toHaveBeenCalledTimes(2);
  });

  it('stamps a stop locally and reports a refused stop as a sentence', async () => {
    getMock.mockResolvedValue({ data: task(), error: null });
    requestStopMock.mockResolvedValueOnce({ error: null });
    const { result } = renderHook(() => useAgentTask('np-1', 't-1', true), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.task?.id).toBe('t-1'));

    getMock.mockResolvedValue({
      data: task({ stopRequestedAt: '2026-12-09T18:06:00.000Z' }),
      error: null,
    });
    let answer: string | null = 'unset';
    await act(async () => {
      answer = await result.current.requestStop();
    });
    expect(answer).toBeNull();
    expect(requestStopMock).toHaveBeenCalledWith('t-1');
    await waitFor(() => expect(result.current.task?.stopRequestedAt).toBeTruthy());

    requestStopMock.mockResolvedValueOnce({ error: new Error('denied') });
    await act(async () => {
      answer = await result.current.requestStop();
    });
    expect(answer).toMatch(/could not ask the task to stop/);
  });

  it('shares one channel per org and closes it with the last listener', () => {
    const first = subscribeToAgentTaskChanges('np-9', () => undefined);
    const second = subscribeToAgentTaskChanges('np-9', () => undefined);
    expect(realtime.opened).toEqual(['agent-tasks:np-9']);
    first();
    expect(realtime.closed).toBe(0);
    second();
    expect(realtime.closed).toBe(1);
    expect(subscribeToAgentTaskChanges('', () => undefined)).toBeTypeOf('function');
  });
});
