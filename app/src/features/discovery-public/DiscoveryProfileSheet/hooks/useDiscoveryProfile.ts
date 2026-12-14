import { useQuery } from '@tanstack/react-query';
import {
  fetchDiscoveryProfile,
  resolveNonprofitRouteId,
  type DiscoveryProfileRecord,
} from './fetchDiscoveryProfile';

export const DISCOVERY_PROFILE_QUERY_KEY = (id: string) => ['discovery-profile', id];

export function useDiscoveryProfile(routeId: string | null | undefined) {
  const resolvedQuery = useQuery({
    queryKey: ['discovery-profile-resolve', routeId ?? ''],
    queryFn: () => resolveNonprofitRouteId(routeId!),
    enabled: Boolean(routeId),
    staleTime: 10 * 60 * 1000,
  });

  const resolvedId = resolvedQuery.data ?? null;

  const profileQuery = useQuery({
    queryKey: DISCOVERY_PROFILE_QUERY_KEY(resolvedId ?? ''),
    queryFn: () => fetchDiscoveryProfile(resolvedId!),
    enabled: Boolean(resolvedId),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: 1,
  });

  return {
    nonprofit: (profileQuery.data as DiscoveryProfileRecord | undefined) ?? null,
    resolvedId,
    isLoading: resolvedQuery.isLoading || profileQuery.isLoading,
    isError: resolvedQuery.isError || profileQuery.isError,
    refetch: profileQuery.refetch,
  };
}
