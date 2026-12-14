/**
 * NONPROFIT DATA HOOKS
 *
 * Centralized data fetching with React Query caching.
 * - 5 minute stale time (data is fresh for 5 mins)
 * - 30 minute cache time (data stays in memory for 30 mins)
 * - Automatic background refetching
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { fetchTotalNonprofitCount, hasCachedNonprofits, getCachedNonprofits } from '@api';
import { useConnectionStatus, ConnectionStatus } from '@lib/connectionResilience';
import { closeRealtimeChannel, isRealtimeAvailable, openRealtimeChannel } from '@lib/realtime';
import { transformNonprofit, isValidNonprofit } from './nonprofitTransform';
import { fetchNonprofitById, fetchNonprofitsIncremental } from './nonprofitFetchers';

// Query Keys
export const QUERY_KEYS = {
  nonprofits: ['nonprofits'],
  nonprofitsLoadMeta: ['nonprofits', 'load-meta'],
  nonprofit: (id) => ['nonprofit', id],
  publicMapItems: ['public_map_items'],
  fastHomepageNonprofits: ['fast_homepage_nonprofits'],
};

/**
 * Hook: Get single nonprofit by ID
 */
export const useNonprofit = (id) => {
  return useQuery({
    queryKey: QUERY_KEYS.nonprofit(id),
    queryFn: () => fetchNonprofitById(id),
    enabled: !!id, // Only run if ID is provided
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
};

/**
 * The nonprofit directory query, plus optional Supabase Realtime for map/admin routes.
 * Streams the map feed in pages (see `fetchNonprofitsIncremental`) so markers paint before the full set loads.
 *
 * @param options.enableLiveRealtime — When true, subscribes to Supabase Realtime for live map
 *   invalidation. Keep false on routes that do not need it: an always-on WebSocket blocks
 *   back/forward cache and makes macOS/browser tab discards more likely when switching windows.
 * @param options.enabled - When false, the initial paged fetch is skipped so the hook stays
 *   idle and `data` is a stable empty array (same identity every render, so memo consumers
 *   do not churn). Realtime subscription still attaches if `enableLiveRealtime` is true
 *   (preserves back-compat for `/map`: usePublicMapFeed disables this query on the v1 feed
 *   but keeps realtime for cache invalidation). Homepage uses `enabled: false` until idle so
 *   first paint runs on the bundled static fixture instead of issuing seven Supabase requests
 *   on mount. AppContent passes `shell.needsNonprofitDirectory` so the directory sweep only
 *   runs on map routes rather than on every route in the app. Default `true`.
 */
/**
 * Stable fallback for renders with no query data (disabled route, first paint).
 * A fresh `[]` per render would defeat downstream `useMemo` deps.
 */
const EMPTY_NONPROFIT_LIST: never[] = [];

export const useProgressiveNonprofits = (
  options: { enableLiveRealtime?: boolean; enabled?: boolean } = {},
) => {
  const { enableLiveRealtime = false, enabled = true } = options;
  const queryClient = useQueryClient();

  const cachedData = hasCachedNonprofits() ? getCachedNonprofits() : undefined;
  const initialData = cachedData
    ? cachedData
        .filter(isValidNonprofit)
        .map(transformNonprofit)
        .filter((np) => np.coordinates !== null)
    : undefined;

  const query = useQuery({
    queryKey: QUERY_KEYS.nonprofits,
    queryFn: async ({ signal }) => {
      let expectedTotal = 0;
      try {
        expectedTotal = (await fetchTotalNonprofitCount()) ?? 0;
      } catch {
        expectedTotal = 0;
      }

      return fetchNonprofitsIncremental((batch) => {
        queryClient.setQueryData(QUERY_KEYS.nonprofits, batch);
        if (expectedTotal > 0) {
          queryClient.setQueryData(QUERY_KEYS.nonprofitsLoadMeta, {
            loaded: batch.length,
            expected: expectedTotal,
          });
        }
      }, signal);
    },
    enabled,
    staleTime: 10 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    retry: false,
    networkMode: 'offlineFirst',
    placeholderData: initialData,
  });

  useEffect(() => {
    const handleConnectionRestored = () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.nonprofits });
    };
    window.addEventListener('connection-restored', handleConnectionRestored);
    return () => window.removeEventListener('connection-restored', handleConnectionRestored);
  }, [queryClient]);

  useEffect(() => {
    const handleInvalidate = () => {
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.nonprofits });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.publicMapItems });
      }, 600);
    };
    window.addEventListener('invalidate-nonprofits', handleInvalidate);
    return () => window.removeEventListener('invalidate-nonprofits', handleInvalidate);
  }, [queryClient]);

  // ── Supabase Realtime — live map updates (optional, route-gated from App) ─────
  useEffect(() => {
    if (!enableLiveRealtime || !isRealtimeAvailable()) return undefined;

    const debounceRef: { timer: ReturnType<typeof setTimeout> | null } = { timer: null };

    const handleChange = (payload) => {
      console.info(
        `🔴 Realtime: ${payload.table || 'nonprofits'} ${payload.eventType}`,
        payload.new?.name || payload.new?.title || payload.old?.id,
      );
      if (debounceRef.timer) clearTimeout(debounceRef.timer);
      debounceRef.timer = setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.publicMapItems });
        window.dispatchEvent(new CustomEvent('invalidate-nonprofits'));
      }, 1500);
    };

    let channel: ReturnType<typeof openRealtimeChannel> = null;

    const subscribe = () => {
      if (channel) return;
      channel = openRealtimeChannel('nonprofits-realtime-map');
      if (!channel) return;
      channel
        .on('postgres_changes', { event: '*', schema: 'public', table: 'nonprofits' }, handleChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'campaigns' }, handleChange)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'nonprofit_events' },
          handleChange,
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'nonprofit_programs' },
          handleChange,
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'nonprofit_admins' },
          handleChange,
        )
        .subscribe();
    };

    const unsubscribe = () => {
      if (debounceRef.timer) {
        clearTimeout(debounceRef.timer);
        debounceRef.timer = null;
      }
      if (channel) {
        closeRealtimeChannel(channel);
        channel = null;
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        unsubscribe();
      } else {
        subscribe();
      }
    };

    if (document.visibilityState === 'visible') {
      subscribe();
    }
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      unsubscribe();
    };
  }, [enableLiveRealtime, queryClient]);

  const base =
    query.error && query.data && query.data.length > 0
      ? { ...query, error: null, isError: false, status: 'success' as const }
      : query;

  const data = base.data ?? EMPTY_NONPROFIT_LIST;
  const loadMeta = queryClient.getQueryData<{ loaded: number; expected: number }>(
    QUERY_KEYS.nonprofitsLoadMeta,
  );
  const isLoading = base.isFetching && data.length === 0;
  const isComplete = !base.isFetching;
  const progress = isComplete
    ? 100
    : loadMeta && loadMeta.expected > 0
      ? Math.min(99, Math.round((loadMeta.loaded / loadMeta.expected) * 100))
      : data.length > 0
        ? 50
        : 0;
  const isFetching = base.isFetching && data.length === 0;

  return {
    data,
    isLoading,
    isComplete,
    isFetching,
    error: base.error,
    progress,
    loadedCount: data.length,
  };
};

/**
 * Hook: Invalidate and refetch nonprofits
 */
export const useRefreshNonprofits = () => {
  const queryClient = useQueryClient();

  return () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.nonprofits });
  };
};

/**
 * Hook: Get connection status for UI feedback
 * Returns the current connection state from the resilience layer
 */
export { useConnectionStatus, ConnectionStatus };

/**
 * Hook: Check if cached data is available
 * Useful for showing "offline mode" indicators
 */
export const useCacheStatus = () => {
  return {
    hasCachedData: hasCachedNonprofits(),
    getCachedData: getCachedNonprofits,
  };
};
