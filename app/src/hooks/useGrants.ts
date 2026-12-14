// useGrants Hook (V2 — Cascade Edition)
// Uses the centralized Mind Light API and TanStack Query for caching and state management.
// When a grant is updated, it cascade-invalidates financials, campaigns, dashboard, etc.
// NO MOCK DATA - returns real data or empty state

import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { grantsApi } from '@api';
import {
  applicationsNotOnTheBooks,
  calculateGrantStats,
  type GrantSourceRow,
} from '@lib/financial';
import { queryKeys } from '@lib/queryKeys';
import { useCascadeMutation } from './useCascadeMutation';

interface GrantRecord {
  id: string;
  [key: string]: unknown;
}

/** A row from either grant table, as the stats read it. */
type GrantStatsRow = Parameters<typeof calculateGrantStats>[0][number] & GrantSourceRow;

export const useGrants = (nonprofitId: string | undefined | null) => {
  const queryClient = useQueryClient();
  const grantsKey = queryKeys.grants.list(nonprofitId);

  // Real orgs keep their pipeline in nonprofit_grant_applications, not in
  // nonprofit_grants (FIN-4b: on 2026-09-24 every real org had 0 grant rows and
  // 6 application rows, $560,000 requested), so the stats read both. This key
  // is shared with the Grants board and the dashboard prefetch, so it MUST use
  // the enriched select; any narrower read poisons their cache.
  const {
    data: rawApplications,
    isLoading: applicationsLoading,
    error: applicationsError,
    refetch: refetchApplications,
  } = useQuery({
    queryKey: queryKeys.grants.applications(nonprofitId),
    queryFn: async () => {
      const { data, error } = await grantsApi.listApplicationsEnriched(nonprofitId as string);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!nonprofitId,
    staleTime: 1000 * 60 * 5,
  });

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
  const updateGrant = useCascadeMutation<
    { data: GrantRecord | null; error: unknown },
    Error,
    { id: string | number; data: Partial<GrantRecord> },
    { previous: unknown }
  >({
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

  // 3. Calculate stats over both tables. An awarded application that
  //    record_awarded_grant already copied into nonprofit_grants is dropped so
  //    it is not counted twice. `grants` stays the nonprofit_grants rows,
  //    because `update` writes to that table.
  const grantRows = grants as GrantStatsRow[];
  const applicationRows = (
    Array.isArray(rawApplications) ? rawApplications : []
  ) as GrantStatsRow[];
  const stats = calculateGrantStats([
    ...grantRows,
    ...applicationsNotOnTheBooks(grantRows, applicationRows),
  ]);
  const loading = isLoading || applicationsLoading;

  const refetchAll = useCallback(async () => {
    const [grantsResult] = await Promise.all([refetch(), refetchApplications()]);
    return grantsResult;
  }, [refetch, refetchApplications]);

  return {
    grants,
    stats,
    loading,
    error: (error ?? applicationsError)?.message,
    hasData,
    isEmpty: !hasData && !loading,
    refetch: refetchAll,
    update: updateGrant.mutate,
  };
};
