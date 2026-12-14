import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { philNotificationsApi, type PhilNotice } from '@api';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { unreadCount } from './noticeModel';

/**
 * The signed-in person's Phil inbox for this workspace (AO6). Notices come from
 * background jobs, so there is no client event to refetch on, and
 * `phil_notifications` is not in the `supabase_realtime` publication (read from
 * `pg_publication_tables` on production, 2026-12-09). So the inbox polls every
 * 30 seconds while the tab is visible; that is what lets the in-app alert card
 * appear soon after a task finishes. Writes touch `read_at` only; they patch
 * the cache first so the badge moves on click, then refetch, so a write the
 * database refused is corrected rather than left looking done.
 *
 * It reads nothing without a signed-in person: a notice belongs to one user,
 * and the landing page's embedded workspace has none.
 */

const POLL_MS = 30_000;

export interface PhilInboxState {
  notices: PhilNotice[];
  unread: number;
  loading: boolean;
  /** True when the read failed. The rail then shows no badge rather than a zero. */
  error: boolean;
  /** True once a read for `scope` has succeeded, so an empty list means empty. */
  ready: boolean;
  /** The workspace these notices belong to; empty when nothing is read. */
  scope: string;
  setRead: (id: string, read: boolean) => Promise<void>;
  markAllRead: () => Promise<void>;
  /** Refetches the notice list, used by card error-state retry buttons. */
  retry?: () => void;
}

export function philInboxQueryKey(nonprofitId: string) {
  return ['workspace', nonprofitId, 'philInbox'] as const;
}

export function usePhilInbox(): PhilInboxState {
  const { nonprofit, user } = useWorkspaceData();
  const signedIn = Boolean(user);
  const nonprofitId = signedIn && typeof nonprofit?.id === 'string' ? nonprofit.id : '';
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: philInboxQueryKey(nonprofitId),
    queryFn: async () => {
      const result = await philNotificationsApi.list(nonprofitId);
      if (result.error) throw result.error;
      return result.data;
    },
    enabled: Boolean(nonprofitId),
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: false,
  });

  const patchCache = useCallback(
    (patch: (notice: PhilNotice) => PhilNotice) => {
      queryClient.setQueryData<PhilNotice[]>(philInboxQueryKey(nonprofitId), (current) =>
        current?.map(patch),
      );
    },
    [queryClient, nonprofitId],
  );

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: philInboxQueryKey(nonprofitId) });
  }, [queryClient, nonprofitId]);

  const setRead = useCallback(
    async (id: string, read: boolean) => {
      const stamp = read ? new Date().toISOString() : null;
      patchCache((notice) => (notice.id === id ? { ...notice, readAt: stamp } : notice));
      await philNotificationsApi.setRead(id, read);
      await refresh();
    },
    [patchCache, refresh],
  );

  const markAllRead = useCallback(async () => {
    if (!nonprofitId) return;
    const stamp = new Date().toISOString();
    patchCache((notice) => (notice.readAt === null ? { ...notice, readAt: stamp } : notice));
    await philNotificationsApi.markAllRead(nonprofitId);
    await refresh();
  }, [nonprofitId, patchCache, refresh]);

  return useMemo(() => {
    const notices = query.data ?? [];
    return {
      notices,
      unread: unreadCount(notices),
      loading: Boolean(nonprofitId) && query.isLoading,
      error: query.isError,
      ready: Boolean(nonprofitId) && query.isSuccess,
      scope: nonprofitId,
      setRead,
      markAllRead,
      retry: () => {
        void refresh();
      },
    };
  }, [
    query.data,
    query.isLoading,
    query.isError,
    query.isSuccess,
    nonprofitId,
    setRead,
    markAllRead,
    refresh,
  ]);
}
