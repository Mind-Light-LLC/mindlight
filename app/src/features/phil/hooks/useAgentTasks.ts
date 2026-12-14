import { useCallback, useContext, useEffect, useState } from 'react';
import { QueryClient, QueryClientContext, useQuery } from '@tanstack/react-query';
import { agentTasksApi, isAgentTaskFinished, type PhilAgentTask } from '@api';
import { closeRealtimeChannel, openRealtimeChannel } from '@lib/realtime';

/**
 * The signed-in person's background tasks (`public.phil_agent_tasks`) for one org, live.
 *
 * Reads go through the `@api` read API, so RLS decides what comes back: the person's own rows
 * in an org where they hold a seat. Freshness comes from two sources at once, because which one
 * works depends on the database, not on this code:
 *
 * - Realtime on the person's rows, multiplexed per org so the card and the tray share one
 *   channel. It only delivers once the table is in the `supabase_realtime` publication
 *   (C2's second slice, `20261210024420_agent_tasks_realtime.sql`); until then it is silent.
 * - A short poll while any task is still queued or running. Once a realtime event has arrived
 *   the poll drops to a slow safety net, and with nothing running there is no poll at all.
 *
 * Off (`enabled` false) issues no read and opens no channel.
 */

export const AGENT_TASK_FAST_POLL_MS = 5_000;
export const AGENT_TASK_SAFETY_POLL_MS = 30_000;

const fallbackQueryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

export function agentTasksQueryKey(nonprofitId: string) {
  return ['workspace', nonprofitId, 'agentTasks'] as const;
}

export function agentTaskQueryKey(nonprofitId: string, taskId: string) {
  return ['workspace', nonprofitId, 'agentTasks', 'one', taskId] as const;
}

type Listener = () => void;
type TaskChannel = NonNullable<ReturnType<typeof openRealtimeChannel>>;
interface ChannelEntry {
  channel: TaskChannel;
  listeners: Set<Listener>;
}
const channels = new Map<string, ChannelEntry>();

/** Listen for any change to this org's task rows. Returns the unsubscribe. */
export function subscribeToAgentTaskChanges(nonprofitId: string, onChange: Listener): () => void {
  if (!nonprofitId) return () => undefined;
  let entry = channels.get(nonprofitId);
  if (!entry) {
    const channel = openRealtimeChannel(`agent-tasks:${nonprofitId}`);
    if (!channel) return () => undefined;
    entry = { channel, listeners: new Set() };
    channels.set(nonprofitId, entry);
    // RLS filters what reaches this socket; the org filter only saves bandwidth.
    channel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'phil_agent_tasks',
          filter: `nonprofit_id=eq.${nonprofitId}`,
        },
        () => channels.get(nonprofitId)?.listeners.forEach((notify) => notify()),
      )
      .subscribe();
  }
  entry.listeners.add(onChange);
  return () => {
    const current = channels.get(nonprofitId);
    if (!current) return;
    current.listeners.delete(onChange);
    if (current.listeners.size === 0) {
      channels.delete(nonprofitId);
      closeRealtimeChannel(current.channel);
    }
  };
}

function useClient(): QueryClient {
  return useContext(QueryClientContext) ?? fallbackQueryClient;
}

/** Subscribe while enabled; flips true on the first realtime event so the poll can slow down. */
function useLiveTasks(client: QueryClient, orgId: string, enabled: boolean): boolean {
  const [heardRealtime, setHeardRealtime] = useState(false);
  useEffect(() => {
    if (!enabled || !orgId) return undefined;
    return subscribeToAgentTaskChanges(orgId, () => {
      setHeardRealtime(true);
      void client.invalidateQueries({ queryKey: agentTasksQueryKey(orgId) });
    });
  }, [client, enabled, orgId]);
  return heardRealtime;
}

function pollInterval(active: boolean, heardRealtime: boolean): number | false {
  if (!active) return false;
  return heardRealtime ? AGENT_TASK_SAFETY_POLL_MS : AGENT_TASK_FAST_POLL_MS;
}

export interface AgentTasksState {
  tasks: PhilAgentTask[];
  /** Tasks still queued or running. */
  activeTasks: PhilAgentTask[];
  loading: boolean;
  error: boolean;
  requestStop: (taskId: string) => Promise<string | null>;
}

const STOP_FAILED = 'Phil could not ask the task to stop. Try again in a moment.';

function useRequestStop(client: QueryClient, orgId: string) {
  return useCallback(
    async (taskId: string): Promise<string | null> => {
      try {
        const { error } = await agentTasksApi.requestStop(taskId);
        if (error) return STOP_FAILED;
        // Stamp the stop locally so the button settles before the next read.
        const stamp = (task: PhilAgentTask): PhilAgentTask =>
          task.id === taskId && !task.stopRequestedAt
            ? { ...task, stopRequestedAt: new Date().toISOString() }
            : task;
        client.setQueryData<PhilAgentTask[]>(agentTasksQueryKey(orgId), (prev) =>
          prev ? prev.map(stamp) : prev,
        );
        client.setQueryData<PhilAgentTask | null>(agentTaskQueryKey(orgId, taskId), (prev) =>
          prev ? stamp(prev) : prev,
        );
        void client.invalidateQueries({ queryKey: agentTasksQueryKey(orgId) });
        return null;
      } catch {
        return STOP_FAILED;
      }
    },
    [client, orgId],
  );
}

/** The newest tasks for the tray. */
export function useAgentTasks(
  nonprofitId: string | null | undefined,
  enabled: boolean,
): AgentTasksState {
  const client = useClient();
  const orgId = nonprofitId?.trim() ?? '';
  const on = enabled && orgId.length > 0;
  const heardRealtime = useLiveTasks(client, orgId, on);
  const query = useQuery(
    {
      queryKey: agentTasksQueryKey(orgId),
      queryFn: async (): Promise<PhilAgentTask[]> => {
        const result = await agentTasksApi.list(orgId);
        if (result.error) throw result.error;
        return result.data;
      },
      enabled: on,
      retry: 1,
      refetchInterval: (q) =>
        pollInterval(
          (q.state.data ?? []).some((t) => !isAgentTaskFinished(t.status)),
          heardRealtime,
        ),
    },
    client,
  );
  const requestStop = useRequestStop(client, orgId);
  const tasks = on ? (query.data ?? []) : [];
  return {
    tasks,
    activeTasks: tasks.filter((t) => !isAgentTaskFinished(t.status)),
    loading: on && query.isPending,
    error: on && query.isError,
    requestStop,
  };
}

export interface AgentTaskState {
  task: PhilAgentTask | null;
  loading: boolean;
  error: boolean;
  requestStop: () => Promise<string | null>;
}

/** One task, for the card that started it. */
export function useAgentTask(
  nonprofitId: string | null | undefined,
  taskId: string | null | undefined,
  enabled: boolean,
): AgentTaskState {
  const client = useClient();
  const orgId = nonprofitId?.trim() ?? '';
  const id = taskId?.trim() ?? '';
  const on = enabled && orgId.length > 0 && id.length > 0;
  const heardRealtime = useLiveTasks(client, orgId, on);
  const query = useQuery(
    {
      queryKey: agentTaskQueryKey(orgId, id),
      queryFn: async (): Promise<PhilAgentTask | null> => {
        const result = await agentTasksApi.get(id);
        if (result.error) throw result.error;
        return result.data;
      },
      enabled: on,
      retry: 1,
      refetchInterval: (q) => {
        const task = q.state.data;
        // A task the start just inserted may not be readable yet; keep looking briefly.
        const active = task === undefined || task === null || !isAgentTaskFinished(task.status);
        return pollInterval(active, heardRealtime);
      },
    },
    client,
  );
  const stop = useRequestStop(client, orgId);
  const requestStop = useCallback(() => stop(id), [stop, id]);
  return {
    task: on ? (query.data ?? null) : null,
    loading: on && query.isPending,
    error: on && query.isError,
    requestStop,
  };
}
