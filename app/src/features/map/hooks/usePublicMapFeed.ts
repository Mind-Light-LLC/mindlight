import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { publicMapApi } from '@/api';
import { QUERY_KEYS, useProgressiveNonprofits } from '@hooks/useNonprofits';
import type { PublicMapItemRow } from '@api/domains/publicMap';
import { mapPublicMapRowsToDiscovery } from '../utils/publicMapFeed';

const PUBLIC_MAP_FEED_V1 = import.meta.env.VITE_PUBLIC_MAP_FEED_V1 === 'true';

export function usePublicMapFeed(
  options: { enableLiveRealtime?: boolean; enabled?: boolean } = {},
) {
  const { enabled = true, ...progressiveOptions } = options;
  // FAIL CLOSED. When the v1 feed is on it is the only feed: the legacy progressive
  // query does not even run. It reads `nonprofits` directly, and the whole point of
  // this path is to be the narrow one, so quietly reverting to the broad query on an
  // empty or failed result would re-widen exactly the surface this exists to close.
  //
  // Previously the projection returned null when the query errored OR returned zero
  // rows, and `projection ?? progressive.data` fell through in both cases. A single
  // empty response was enough to put the broad query back in front of anonymous
  // browsers with no signal that it had happened.
  const progressive = useProgressiveNonprofits({
    ...progressiveOptions,
    enabled: enabled && !PUBLIC_MAP_FEED_V1,
  });
  const queryClient = useQueryClient();

  const mapQuery = useQuery({
    queryKey: QUERY_KEYS.publicMapItems,
    queryFn: async () => {
      const { data, error } = await publicMapApi.listItems();
      if (error) throw error instanceof Error ? error : new Error(String(error));
      return mapPublicMapRowsToDiscovery(data as PublicMapItemRow[]);
    },
    enabled: enabled && PUBLIC_MAP_FEED_V1,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    retry: false,
    networkMode: 'offlineFirst',
  });

  useEffect(() => {
    if (!PUBLIC_MAP_FEED_V1) return undefined;
    const onRestore = () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.publicMapItems });
    };
    window.addEventListener('connection-restored', onRestore);
    return () => window.removeEventListener('connection-restored', onRestore);
  }, [queryClient]);

  // Which feed owns this render is decided by the flag alone, never by whether the
  // v1 query happened to return rows. An empty v1 result is an empty map.
  const usesPublicMapFeed = PUBLIC_MAP_FEED_V1;

  const data = useMemo(() => {
    if (!usesPublicMapFeed) return progressive.data;
    return Array.isArray(mapQuery.data) ? mapQuery.data : [];
  }, [usesPublicMapFeed, mapQuery.data, progressive.data]);

  const isFetching =
    data.length === 0 && (usesPublicMapFeed ? mapQuery.isFetching : progressive.isFetching);
  const progress = !isFetching || data.length > 0 ? 100 : 0;

  // On the v1 feed an error is reported even when stale rows are still in cache.
  // Suppressing it while data happened to be present is how a broken narrow feed
  // would look healthy right up until the cache expired. The legacy path keeps its
  // previous behaviour, where a partial progressive result is genuinely usable.
  const rawError = usesPublicMapFeed ? mapQuery.error : progressive.error;
  const error = usesPublicMapFeed ? rawError : data.length > 0 ? null : rawError;

  return {
    data,
    usesPublicMapFeed,
    isLoading:
      data.length === 0 && (usesPublicMapFeed ? mapQuery.isFetching : progressive.isLoading),
    isComplete: usesPublicMapFeed ? !mapQuery.isFetching : progressive.isComplete,
    isFetching,
    error,
    progress,
  };
}
