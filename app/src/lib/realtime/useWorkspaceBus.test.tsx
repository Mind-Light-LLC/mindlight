import React from 'react';
import { act, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type PostgresChangesHandler = (payload: Record<string, unknown>) => void;

const busMocks = vi.hoisted(() => {
  const listeners: Array<{
    table: string;
    event: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
    handler: PostgresChangesHandler;
  }> = [];
  return {
    listeners,
    removeChannelSpy: vi.fn(),
  };
});

const { listeners, removeChannelSpy } = busMocks;

vi.mock('@lib/supabaseClient', () => {
  const channelFactory = () => {
    const chain = {
      on: vi.fn((_type: string, cfg: { table: string; event: string }, handler: unknown) => {
        busMocks.listeners.push({
          table: cfg.table,
          event: cfg.event as 'INSERT' | 'UPDATE' | 'DELETE' | '*',
          handler: handler as PostgresChangesHandler,
        });
        return chain;
      }),
      subscribe: vi.fn(() => chain),
    };
    return chain;
  };
  return {
    supabase: {
      channel: vi.fn(channelFactory),
      removeChannel: busMocks.removeChannelSpy,
    },
  };
});

import { WORKSPACE_DATA_CHANGED_EVENT } from './workspaceRealtimeEvents';
import { useWorkspaceBus } from './useWorkspaceBus';
import { WORKSPACE_TABLES, buildWorkspaceQueryKey } from './workspaceTables';

const Harness = ({ nonprofitId }: { nonprofitId: string | null }) => {
  useWorkspaceBus(nonprofitId);
  return null;
};

describe('useWorkspaceBus', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.useFakeTimers();
    listeners.length = 0;
    removeChannelSpy.mockClear();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  afterEach(() => {
    vi.useRealTimers();
    queryClient.clear();
  });

  const renderHarness = (nonprofitId: string | null) =>
    render(
      <QueryClientProvider client={queryClient}>
        <Harness nonprofitId={nonprofitId} />
      </QueryClientProvider>,
    );

  it('registers a postgres_changes handler for every workspace table', () => {
    renderHarness('np-1');
    expect(listeners).toHaveLength(WORKSPACE_TABLES.length);
    const tables = listeners.map((l) => l.table).sort();
    const expected = WORKSPACE_TABLES.map((e) => e.table).sort();
    expect(tables).toEqual(expected);
  });

  it('does not subscribe when nonprofitId is null', () => {
    renderHarness(null);
    expect(listeners).toHaveLength(0);
  });

  it('debounces bursts and invalidates the right TanStack Query keys', () => {
    renderHarness('np-1');

    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const teamHandler = listeners.find((l) => l.table === 'nonprofit_team')!.handler;
    const adminsHandler = listeners.find((l) => l.table === 'nonprofit_admins')!.handler;
    const donationsHandler = listeners.find((l) => l.table === 'donations')!.handler;

    act(() => {
      teamHandler({ eventType: 'INSERT', new: { id: 'a' }, old: null });
      adminsHandler({ eventType: 'UPDATE', new: { id: 'b' }, old: { id: 'b' } });
      donationsHandler({ eventType: 'INSERT', new: { id: 'd' }, old: null });
    });

    expect(invalidateSpy).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(250);
    });

    expect(invalidateSpy).toHaveBeenCalledTimes(3);
    const teamEntry = WORKSPACE_TABLES.find((e) => e.table === 'nonprofit_team')!;
    const adminsEntry = WORKSPACE_TABLES.find((e) => e.table === 'nonprofit_admins')!;
    const donationsEntry = WORKSPACE_TABLES.find((e) => e.table === 'donations')!;

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: buildWorkspaceQueryKey('np-1', teamEntry),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: buildWorkspaceQueryKey('np-1', adminsEntry),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: buildWorkspaceQueryKey('np-1', donationsEntry),
    });
  });

  it('dispatches one ml:workspace-data-changed event per debounce window with aggregated tables', () => {
    renderHarness('np-1');
    const eventSpy = vi.fn();
    window.addEventListener(WORKSPACE_DATA_CHANGED_EVENT, eventSpy as EventListener);

    const teamHandler = listeners.find((l) => l.table === 'nonprofit_team')!.handler;
    const adminsHandler = listeners.find((l) => l.table === 'nonprofit_admins')!.handler;

    act(() => {
      teamHandler({ eventType: 'INSERT', new: { id: 'a' }, old: null });
      teamHandler({ eventType: 'UPDATE', new: { id: 'a' }, old: { id: 'a' } });
      adminsHandler({ eventType: 'INSERT', new: { id: 'b' }, old: null });
      vi.advanceTimersByTime(250);
    });

    expect(eventSpy).toHaveBeenCalledTimes(1);
    const customEvent = eventSpy.mock.calls[0][0] as CustomEvent<{
      nonprofitId: string;
      tables: string[];
      changes: unknown[];
    }>;
    expect(customEvent.detail.nonprofitId).toBe('np-1');
    expect(customEvent.detail.tables.sort()).toEqual(['nonprofit_admins', 'nonprofit_team']);
    expect(customEvent.detail.changes).toHaveLength(3);

    window.removeEventListener(WORKSPACE_DATA_CHANGED_EVENT, eventSpy as EventListener);
  });

  it('removes the channel on unmount', () => {
    const { unmount } = renderHarness('np-1');
    unmount();
    expect(removeChannelSpy).toHaveBeenCalledTimes(1);
  });
});
