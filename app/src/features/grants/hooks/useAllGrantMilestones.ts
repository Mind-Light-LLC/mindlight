/**
 * useAllGrantMilestones -- React Query hook for the grant workspace timeline.
 *
 * Fetches all grant_application_milestones for a nonprofit org in one query
 * (no N+1). Also derives applicationTitles and ownerNames lookup maps so the
 * timeline transforms stay pure. Moved here from the retired GrantGanttView
 * tree (deleted 2026-09-01, cell D0.3); GrantWorkspaceV2 is its only consumer.
 *
 * Data access: @api barrel only (grantMilestonesApi). No direct supabase calls.
 */

import { useEffect } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { grantMilestonesApi, type GrantApplicationMilestone } from '@api';
import { queryKeys } from '@lib/queryKeys';

const MILESTONES_STALE_MS = 1000 * 60 * 5;

async function fetchAllGrantMilestones(nonprofitId: string): Promise<GrantApplicationMilestone[]> {
  const { data, error } = await grantMilestonesApi.listForNonprofit(nonprofitId);
  if (error) throw new Error(error.message);
  return data;
}

/** Warm the milestones cache before the Timeline Builder tab opens. */
export function prefetchAllGrantMilestones(
  queryClient: QueryClient,
  nonprofitId: string | null | undefined,
): void {
  if (!nonprofitId) return;
  void queryClient.prefetchQuery({
    queryKey: queryKeys.grants.allMilestones(nonprofitId),
    queryFn: () => fetchAllGrantMilestones(nonprofitId),
    staleTime: MILESTONES_STALE_MS,
  });
}

/** Prefetch org milestones when the grant workspace mounts. */
export function usePrefetchAllGrantMilestones(nonprofitId: string | null | undefined): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    prefetchAllGrantMilestones(queryClient, nonprofitId);
  }, [nonprofitId, queryClient]);
}

export interface AllGrantMilestonesResult {
  milestones: GrantApplicationMilestone[];
  /** applicationId -> a best-effort title derived from available fields */
  applicationTitles: Record<string, string>;
  /** owner_profile_id -> display name (currently placeholder, filled post Wave 2) */
  ownerNames: Record<string, string>;
  loading: boolean;
  error: Error | null;
}

/**
 * Returns all milestones for the given nonprofit org, plus lookup maps for
 * group labels used by the timeline transforms.
 *
 * `applicationTitles`: because the current `grant_application_milestones` row
 * does not embed the application title, we use the application_id itself as a
 * short label (truncated to 8 chars). Wave 2 can enrich this via a join or
 * secondary query when application title data is available.
 *
 * `ownerNames`: similarly not embedded in the milestone row. Wave 2 can replace
 * the placeholder with a profiles lookup. For now the timeline will show the
 * owner_profile_id truncated as the group label for "by person" mode.
 */
export function useAllGrantMilestones(nonprofitId: string): AllGrantMilestonesResult {
  const enabled = Boolean(nonprofitId);

  const query = useQuery({
    queryKey: queryKeys.grants.allMilestones(nonprofitId),
    enabled,
    staleTime: MILESTONES_STALE_MS,
    queryFn: () => fetchAllGrantMilestones(nonprofitId),
  });

  const milestones = query.data ?? [];

  // Derive applicationTitles from the milestone rows (no extra fetch needed).
  // Uses application_id short-form as a fallback title.
  const applicationTitles: Record<string, string> = {};
  for (const m of milestones) {
    if (!applicationTitles[m.application_id]) {
      applicationTitles[m.application_id] = `Grant ${m.application_id.slice(0, 8)}`;
    }
  }

  // ownerNames: placeholder map; Wave 2 will enrich via profiles fetch.
  const ownerNames: Record<string, string> = {};
  for (const m of milestones) {
    if (m.owner_profile_id && !ownerNames[m.owner_profile_id]) {
      ownerNames[m.owner_profile_id] = `Member ${m.owner_profile_id.slice(0, 8)}`;
    }
  }

  return {
    milestones,
    applicationTitles,
    ownerNames,
    loading: query.isLoading,
    error: (query.error as Error | null) ?? null,
  };
}
