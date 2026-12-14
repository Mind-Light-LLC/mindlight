import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { agentTaskFeed, assistantActions } from '@api';
import { buildLedger, groupLedger } from './agentTaskLedger';
import type { AgentTaskGroups, AgentTaskRecord } from './types';

/**
 * Live agent-task ledger for one nonprofit.
 *
 * Query keys sit under the workspace realtime bus contract
 * (`['workspace', nonprofitId, 'philWorkItems' | 'philJobs', ...]`), so a
 * committed change to either table invalidates and refetches within one
 * debounce window (~250ms). The interval refetch is a resilience backstop,
 * tab-visible only: it keeps `phil_jobs` honest until that table's realtime
 * publication migration is applied to prod, and survives dropped channels
 * afterward (same philosophy as philSupabaseJob's polling fallback).
 */

const BACKSTOP_REFETCH_MS = 15_000;

export interface AgentTaskLedgerState extends AgentTaskGroups {
  records: AgentTaskRecord[];
  loading: boolean;
  error: boolean;
  refetch: () => void;
}

export function useAgentTaskLedger(
  nonprofitId: string,
  viewerCanApprove: boolean,
): AgentTaskLedgerState {
  const enabled = Boolean(nonprofitId);

  const workItemsQuery = useQuery({
    queryKey: ['workspace', nonprofitId, 'philWorkItems', 'agentTaskLedger'],
    queryFn: async () => {
      const result = await agentTaskFeed.listAgentWorkItems(nonprofitId);
      if (result.error) throw result.error;
      // The org clock the rows were read at rides with them, so every record
      // can say how much changed since Phil proposed it (the org clock,
      // docs/engineering/ADR_ORG_CLOCK.md). Null when the feed did not carry it.
      return { rows: result.data, orgClock: result.orgClock ?? null };
    },
    enabled,
    refetchInterval: BACKSTOP_REFETCH_MS,
    refetchIntervalInBackground: false,
  });

  const jobsQuery = useQuery({
    queryKey: ['workspace', nonprofitId, 'philJobs', 'agentTaskLedger'],
    queryFn: async () => {
      const result = await agentTaskFeed.listAgentJobs(nonprofitId);
      if (result.error) throw result.error;
      return result.data;
    },
    enabled,
    refetchInterval: BACKSTOP_REFETCH_MS,
    refetchIntervalInBackground: false,
  });

  const records = useMemo(
    () =>
      buildLedger(
        workItemsQuery.data?.rows ?? [],
        jobsQuery.data ?? [],
        viewerCanApprove,
        // The same resolver the execute path runs, so the button a row offers
        // and what approving it would actually do can never disagree.
        assistantActions.canExecuteWorkItemDraft,
        workItemsQuery.data?.orgClock ?? null,
      ),
    [workItemsQuery.data, jobsQuery.data, viewerCanApprove],
  );

  const groups = useMemo(() => groupLedger(records), [records]);

  const refetchWorkItems = workItemsQuery.refetch;
  const refetchJobs = jobsQuery.refetch;
  const refetch = useCallback(() => {
    void refetchWorkItems();
    void refetchJobs();
  }, [refetchWorkItems, refetchJobs]);

  return {
    records,
    needsApproval: groups.needsApproval,
    running: groups.running,
    recent: groups.recent,
    loading: workItemsQuery.isLoading || jobsQuery.isLoading,
    error: workItemsQuery.isError || jobsQuery.isError,
    refetch,
  };
}
