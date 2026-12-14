import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { assistantActions } from '@api';
import { agentTaskDetailApi, type PhilAgentTaskDetail } from '@api/domains/agentTasksDetail';
import { buildLedger } from '../agentTaskLedger';
import type { AgentTaskRecord } from '../types';

/**
 * The data behind one task result: the task row (owner-only by RLS) and the work items it staged.
 *
 * The work-item read is gated on the task read returning a row. Members can read every work item
 * in their org, so reading by origin before ownership is proven would show a teammate's staged
 * changes to anyone holding the link. A task that is not the caller's reads as not found and
 * nothing else is fetched.
 *
 * Query keys sit under the workspace realtime bus (`['workspace', orgId, 'philWorkItems', ...]`),
 * so an approval made anywhere refreshes this view. A running task re-reads every few seconds.
 */

const LIVE_REFETCH_MS = 5_000;

export interface TaskResultState {
  task: PhilAgentTaskDetail | null;
  loading: boolean;
  error: boolean;
  /** The read succeeded and no task came back: missing, deleted, or someone else's. */
  notFound: boolean;
  records: AgentTaskRecord[];
  itemsLoading: boolean;
  itemsError: boolean;
  refetch: () => void;
}

export function useTaskResult(
  taskId: string | null,
  nonprofitId: string,
  viewerCanApprove: boolean,
  enabled: boolean,
): TaskResultState {
  const id = taskId ?? '';
  const detailQuery = useQuery({
    queryKey: ['workspace', nonprofitId, 'philAgentTasks', 'detail', id],
    queryFn: async () => {
      const r = await agentTaskDetailApi.getDetail(id);
      if (r.error) throw r.error;
      return r.data;
    },
    enabled: enabled && id.length > 0,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'running' || status === 'queued' ? LIVE_REFETCH_MS : false;
    },
    refetchIntervalInBackground: false,
  });

  const task = detailQuery.data ?? null;
  const owned = Boolean(task && nonprofitId);

  const itemsQuery = useQuery({
    queryKey: ['workspace', nonprofitId, 'philWorkItems', 'agentTaskResult', id],
    queryFn: async () => {
      const r = await agentTaskDetailApi.listWorkItems(nonprofitId, id);
      if (r.error) throw r.error;
      return r.data;
    },
    enabled: enabled && owned,
  });

  const records = useMemo(
    () =>
      owned
        ? buildLedger(
            itemsQuery.data ?? [],
            [],
            viewerCanApprove,
            assistantActions.canExecuteWorkItemDraft,
          )
        : [],
    [owned, itemsQuery.data, viewerCanApprove],
  );

  const refetchDetail = detailQuery.refetch;
  const refetchItems = itemsQuery.refetch;
  const refetch = useCallback(() => {
    void refetchDetail();
    if (owned) void refetchItems();
  }, [owned, refetchDetail, refetchItems]);

  return {
    task,
    loading: detailQuery.isPending && enabled && id.length > 0,
    error: detailQuery.isError,
    notFound: detailQuery.isSuccess && !task,
    records,
    itemsLoading: owned && itemsQuery.isPending,
    itemsError: itemsQuery.isError,
    refetch,
  };
}
