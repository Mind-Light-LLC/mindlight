/**
 * Network edges for the map, fetched once and shared.
 *
 * **Why this fails OPEN rather than closed, which is the opposite of most
 * things in this repo.** A failed edge fetch means we do not know who belongs
 * to whom. Treating that as "everything is a member" would blank most of the
 * map; treating it as "nothing is a member" shows every organisation, which is
 * exactly the behaviour the map had before networks existed. The worst case of
 * failing open is a few extra pins for one org; the worst case of failing
 * closed is organisations silently disappearing with no error a donor can see.
 *
 * Suppression is a presentation nicety, not a permission boundary. Nothing here
 * is hidden for privacy: every member is a public organisation with a public
 * profile, and the edge itself is public. So there is no security argument for
 * failing closed, and the availability argument for failing open is decisive.
 */
import { useQuery } from '@tanstack/react-query';
import { nonprofitNetworksApi } from '@api';
import type { NetworkEdge } from '../utils/networkLayer';

export const NETWORK_EDGES_QUERY_KEY = ['nonprofit-network-edges'] as const;

export interface UseNetworkEdgesResult {
  edges: NetworkEdge[];
  /** True while the first fetch is in flight. Nothing is suppressed until it lands. */
  loading: boolean;
  /** Set when the fetch failed. The map still renders, unsuppressed. */
  error: Error | null;
}

/** Stable empty array, so an idle or failed fetch never re-renders consumers. */
const NO_EDGES: NetworkEdge[] = [];

export function useNetworkEdges(enabled = true): UseNetworkEdgesResult {
  const query = useQuery({
    queryKey: NETWORK_EDGES_QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await nonprofitNetworksApi.listEdges();
      if (error) throw error instanceof Error ? error : new Error(String(error));
      return data.map((row) => ({
        parentNonprofitId: row.parent_nonprofit_id,
        childNonprofitId: row.child_nonprofit_id,
        memberRole: row.member_role,
      }));
    },
    enabled,
    // Membership changes when an organisation is onboarded or leaves a network,
    // which is a human-paced event. An hour is generous and keeps this off the
    // critical path of every pan.
    staleTime: 60 * 60 * 1000,
    gcTime: 2 * 60 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  return {
    edges: query.data ?? NO_EDGES,
    loading: query.isLoading,
    error: (query.error as Error | null) ?? null,
  };
}
