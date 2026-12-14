import { useEffect, useRef, useState } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { closeRealtimeChannel, isRealtimeAvailable, openRealtimeChannel } from './realtimeChannel';
import { WORKSPACE_TABLES, buildWorkspaceQueryKey } from './workspaceTables';
import {
  WORKSPACE_DATA_CHANGED_EVENT,
  type WorkspaceRealtimeChange,
} from './workspaceRealtimeEvents';

export type WorkspaceBusStatus = 'idle' | 'connecting' | 'open' | 'closed' | 'error';

export interface WorkspaceBusHandle {
  status: WorkspaceBusStatus;
}

// Debounce window: coalesce bursts of changes (e.g. a server-side transaction
// that writes to admins + team + profiles + nonprofits in sequence) into a
// single invalidation pass. 250ms feels instant to a human but comfortably
// groups a backend txn that fans out over Postgres logical decoding.
const FLUSH_DEBOUNCE_MS = 250;

interface PendingChange {
  table: string;
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  new: Record<string, unknown> | null;
  old: Record<string, unknown> | null;
  commitTimestamp: string | null;
}

function flushChanges(
  nonprofitId: string,
  buffer: PendingChange[],
  queryClient: QueryClient,
): void {
  if (buffer.length === 0) return;

  const uniqueTables = Array.from(new Set(buffer.map((c) => c.table)));

  // Adapter 1: TanStack Query — invalidate the canonical workspace keys for
  // every affected table so any useQuery bound to them refetches.
  for (const table of uniqueTables) {
    const entry = WORKSPACE_TABLES.find((e) => e.table === table);
    if (!entry) continue;
    queryClient.invalidateQueries({ queryKey: buildWorkspaceQueryKey(nonprofitId, entry) });
  }

  // Adapter 2: DOM event — useState-based pages and any future listener.
  if (typeof window !== 'undefined') {
    const detail: {
      nonprofitId: string;
      tables: string[];
      changes: WorkspaceRealtimeChange[];
    } = {
      nonprofitId,
      tables: uniqueTables,
      changes: buffer.map((c) => ({
        table: c.table,
        eventType: c.eventType,
        new: c.new,
        old: c.old,
        commitTimestamp: c.commitTimestamp,
      })),
    };
    window.dispatchEvent(new CustomEvent(WORKSPACE_DATA_CHANGED_EVENT, { detail }));
  }
}

/**
 * Mount once at the dashboard root when a nonprofit workspace is active.
 *
 * Subscribes to the `supabase_realtime` publication on every table listed in
 * `WORKSPACE_TABLES`, filtered by the active nonprofit_id. Delivers each
 * committed change through two adapters:
 *
 *   1. TanStack Query: invalidates queries keyed by
 *      `['workspace', nonprofitId, ...tableQueryKey]`.
 *   2. DOM CustomEvent `ml:workspace-data-changed` for useState-based code
 *      that opts in via `useWorkspaceInvalidate(tables, cb)`.
 *
 * Returns a `{ status }` handle useful for diagnostics overlays. Cleanly
 * unsubscribes and removes the channel on unmount or when `nonprofitId`
 * changes, so switching workspaces is safe.
 */
export function useWorkspaceBus(nonprofitId: string | null | undefined): WorkspaceBusHandle {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<WorkspaceBusStatus>('idle');
  const bufferRef = useRef<PendingChange[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isRealtimeAvailable() || !nonprofitId) {
      setStatus('idle');
      return undefined;
    }

    setStatus('connecting');

    const currentNonprofitId = nonprofitId;

    const scheduleFlush = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        const drained = bufferRef.current;
        bufferRef.current = [];
        timerRef.current = null;
        flushChanges(currentNonprofitId, drained, queryClient);
      }, FLUSH_DEBOUNCE_MS);
    };

    let channel = openRealtimeChannel(`workspace:${currentNonprofitId}`);
    if (!channel) {
      setStatus('idle');
      return undefined;
    }

    for (const entry of WORKSPACE_TABLES) {
      const filterColumn = entry.filterColumn ?? 'nonprofit_id';
      channel = channel.on(
        // deno-lint-ignore no-explicit-any
        'postgres_changes' as any,
        {
          event: entry.events ?? '*',
          schema: 'public',
          table: entry.table,
          filter: `${filterColumn}=eq.${currentNonprofitId}`,
        },
        // deno-lint-ignore no-explicit-any
        (payload: any) => {
          const eventType = (payload?.eventType || '').toUpperCase() as PendingChange['eventType'];
          if (eventType !== 'INSERT' && eventType !== 'UPDATE' && eventType !== 'DELETE') return;
          bufferRef.current.push({
            table: entry.table,
            eventType,
            new: (payload?.new ?? null) as Record<string, unknown> | null,
            old: (payload?.old ?? null) as Record<string, unknown> | null,
            commitTimestamp: payload?.commit_timestamp ?? null,
          });
          scheduleFlush();
        },
      );
    }

    channel.subscribe((subscribeStatus) => {
      if (subscribeStatus === 'SUBSCRIBED') {
        setStatus('open');
      } else if (subscribeStatus === 'CHANNEL_ERROR' || subscribeStatus === 'TIMED_OUT') {
        setStatus('error');
      } else if (subscribeStatus === 'CLOSED') {
        setStatus('closed');
      }
      if (import.meta.env?.DEV) {
        // eslint-disable-next-line no-console
        console.debug(`[workspace-bus] ${currentNonprofitId} → ${subscribeStatus}`);
      }
    });

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      // Flush anything pending so consumers don't miss the last burst.
      if (bufferRef.current.length > 0) {
        flushChanges(currentNonprofitId, bufferRef.current, queryClient);
        bufferRef.current = [];
      }
      closeRealtimeChannel(channel);
      setStatus('closed');
    };
  }, [nonprofitId, queryClient]);

  return { status };
}
