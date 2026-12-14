// useGrants Hook (V2 — Cascade Edition)
// Uses the centralized Mind Light API and TanStack Query for caching and state management.
// When a grant is updated, it cascade-invalidates financials, campaigns, dashboard, etc.
// NO MOCK DATA - returns real data or empty state

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { grantsApi } from '@api';
import { calculateGrantStats } from '@lib/financial';
import { queryKeys } from '@lib/queryKeys';
import { useCascadeMutation } from '@hooks/useCascadeMutation';

interface GrantRecord {
  id: string;
  [key: string]: unknown;
}

interface UpdateGrantVariables {
  id: string;
  data: Partial<GrantRecord>;
}

interface UpdateGrantContext {
  previous: unknown;
}

export const useGrants = (nonprofitId: string | undefined | null) => {
  const queryClient = useQueryClient();
  const grantsKey = queryKeys.grants.list(nonprofitId);

  // 1. Fetching logic
  const {
    data: rawGrants,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: grantsKey,
    queryFn: async () => {
      const { data, error } = await grantsApi.list(nonprofitId);
      if (error) throw error;
      return data;
    },
    enabled: !!nonprofitId,
    staleTime: 1000 * 60 * 5,
  });

  const grants = rawGrants && rawGrants.length > 0 ? rawGrants : [];
  const hasData = grants.length > 0;

  // 2. Mutation with optimistic update + CASCADE invalidation
  //    When a grant is updated (especially status → 'awarded'),
  //    the cascade map automatically invalidates:
  //      → financials (grant awards = revenue)
  //      → campaigns  (grants linked to campaigns)
  //      → dashboard  (overview stats change)
  //      → goals      (grants may fund goals)
  //      → programs   (grants fund programs)
  //      → funds      (grant money goes into funds)
  const updateGrant = useCascadeMutation<unknown, Error, UpdateGrantVariables, UpdateGrantContext>({
    domain: 'grants',
    nonprofitId,
    primaryKeys: [grantsKey],
    mutationFn: ({ id, data }) => grantsApi.update(id, data),
    onMutate: async ({ id, data: updates }) => {
      await queryClient.cancelQueries({ queryKey: grantsKey });
      const previous = queryClient.getQueryData(grantsKey);
      queryClient.setQueryData(grantsKey, (old: GrantRecord[] = []) =>
        old.map((g) => (g.id === id ? { ...g, ...updates } : g)),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      queryClient.setQueryData(grantsKey, context?.previous);
    },
  });

  // 3. Calculate stats using pure financial functions
  const stats = calculateGrantStats(grants);

  return {
    grants,
    stats,
    loading: isLoading,
    error: error?.message,
    hasData,
    isEmpty: !hasData && !isLoading,
    refetch,
    update: updateGrant.mutate,
  };
};
