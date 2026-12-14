import { useEffect, useRef } from 'react';
import {
  WORKSPACE_DATA_CHANGED_EVENT,
  type WorkspaceDataChangedEvent,
} from './workspaceRealtimeEvents';

/**
 * Opt-in adapter for useState-based pages that haven't migrated to TanStack
 * Query yet (e.g. `useDashboardData`). Listens for the bus-wide DOM event
 * and invokes `callback` exactly once whenever any of the watched tables
 * change in this workspace.
 *
 * Consumers stay unaware of the channel machinery; they just say "when
 * these tables change, refresh my local state" and the bus handles the
 * rest (debounce, dedup, reconnect, teardown).
 *
 * @example
 *   useWorkspaceInvalidate(['nonprofit_team', 'nonprofit_invitations'], fetchDashboardData);
 *
 * The optional `nonprofitId` filters events to a single workspace; omit it
 * to fire on changes from any workspace the user happens to be part of
 * (rare; most pages are scoped to one at a time).
 */
export function useWorkspaceInvalidate(
  watchedTables: readonly string[],
  callback: () => void,
  nonprofitId?: string | null,
): void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  const tablesKey = watchedTables.join('|');

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (watchedTables.length === 0) return undefined;

    const handler = (evt: WorkspaceDataChangedEvent) => {
      const detail = evt.detail;
      if (!detail) return;
      if (nonprofitId && detail.nonprofitId !== nonprofitId) return;

      const watchedSet = new Set(watchedTables);
      if (detail.tables.some((t) => watchedSet.has(t))) {
        callbackRef.current();
      }
    };

    window.addEventListener(WORKSPACE_DATA_CHANGED_EVENT, handler);
    return () => {
      window.removeEventListener(WORKSPACE_DATA_CHANGED_EVENT, handler);
    };
    // tablesKey captures identity of `watchedTables`; `nonprofitId` filters
    // per-workspace.
  }, [tablesKey, nonprofitId, watchedTables]);
}
