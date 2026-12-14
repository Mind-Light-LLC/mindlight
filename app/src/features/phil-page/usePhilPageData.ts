import { useCallback, useMemo, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { agentTaskFeed, intelligenceApi, philTranscriptsApi, type PhilTranscriptRow } from '@api';
import { useAgentTaskLedger, type AgentTaskRecord } from '@features/agent-tasks';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import type { PhilGuardrailsPanel, PhilGuardrailsPatch } from './PhilGuardrailsCard';
import {
  normalizePhilConversations,
  type PhilConversationPreviewRow,
  type PhilConversationsRead,
} from './philActionCardFaces';
import { buildActivityRows, type ActivityRow } from './philPageActivity';
import {
  buildDoors,
  buildReachGroups,
  buildWorkingRows,
  canControlPhil,
  canReadTurnLog,
  countActiveSeats,
  type DoorTile,
  type LedgerState,
  type ReachGroup,
  type WorkingRow,
} from './philPageModel';
import type { ChannelUsage } from './philPageNow';

export { normalizePhilConversations, type PhilConversationPreviewRow, type PhilConversationsRead };

/**
 * Everything the Phil page reads and governs:
 *  - Agent-task ledger (`phil_work_items` capped at 100, `phil_jobs` at 50) + job progress
 *  - Leadership job stop/cancel (`phil-ops` `job-cancel`, server-confirmed)
 *  - Organization guardrails (`phil-ops` `guardrails-get` / `guardrails-set`, server-confirmed)
 *  - Org turn log (`phil_turns` including `user_id`, twenty per page)
 *  - Outside-agents switch and keys from `phil-ops`
 */

const BACKSTOP_REFETCH_MS = 15_000;
/** Twenty: one voice recording alone can leave a dozen fragments in the log. */
export const ACTIVITY_PAGE_SIZE = 20;

export interface PhilPageLog {
  /** False when the turn log's read policy would hand this viewer nothing. */
  readable: boolean;
  rows: ActivityRow[];
  loading: boolean;
  error: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  loadMore: () => void;
  retry: () => void;
}

interface PhilJobControl {
  canCancel: boolean;
  cancellingJobId: string | null;
  error: string | null;
  cancel: (jobId: string) => Promise<void>;
}

export interface PhilPageData {
  ledger: LedgerState;
  waiting: AgentTaskRecord[];
  working: WorkingRow[];
  retryLedger: () => void;
  jobControl: PhilJobControl;
  guardrails: PhilGuardrailsPanel;
  log: PhilPageLog;
  conversations: PhilConversationsRead;
  doors: DoorTile[];
  /** When each channel last carried a turn, for the door tiles. */
  channelUsage: ChannelUsage;
  reach: ReachGroup[];
  openTab: (tabId: string) => void;
  nonprofitId: string;
  userId: string | null;
  isAdminViewer: boolean;
  /** The team roster as the workspace loaded it; not an array until it has. */
  team: unknown;
  /** A Pro-eligible plan (SMS and WhatsApp). Null while unknown. */
  textOnPlan: boolean | null;
}

type WorkspaceShell = {
  isAdminOrFounder?: boolean;
  setDashboardTab?: (tabId: string) => void;
  meetsTierRequirement?: (tier: string) => boolean;
};

/** Live outside-agent keys in phil-ops `listPhilApiKeys` (`{ keys }`); a revoked key does not count. */
export function countLiveKeys(data: unknown): number | null {
  const keys = data !== null && typeof data === 'object' ? (data as { keys?: unknown }).keys : null;
  if (!Array.isArray(keys)) return null;
  return keys.filter(
    (k) =>
      k !== null && typeof k === 'object' && (k as { revoked_at?: unknown }).revoked_at === null,
  ).length;
}

const SAVE_GUARDRAILS_ERR = "Could not save Phil's guardrails. Please retry.";
const CANCEL_JOB_ERR = 'Could not stop this Phil job. Please retry.';
type ListConvsFn = (
  npId: string,
  uId: string,
  key?: string,
) => Promise<{ data?: unknown; error?: Error | null }>;

export function usePhilPageData(): PhilPageData {
  const queryClient = useQueryClient();
  const { nonprofit, user, team } = useWorkspaceData();
  const { isAdminOrFounder, setDashboardTab, meetsTierRequirement } =
    useWorkspace() as WorkspaceShell;
  const nonprofitId = typeof nonprofit?.id === 'string' ? nonprofit.id : '';
  const userId = typeof user?.id === 'string' ? user.id : null;
  const canControl = canControlPhil(team, userId, Boolean(isAdminOrFounder));
  const ledger = useAgentTaskLedger(nonprofitId, Boolean(isAdminOrFounder));

  const [savingGuardrails, setSavingGuardrails] = useState(false);
  const [saveGuardrailsError, setSaveGuardrailsError] = useState<string | null>(null);
  const [cancellingJobId, setCancellingJobId] = useState<string | null>(null);
  const [cancelJobError, setCancelJobError] = useState<string | null>(null);

  const jobs = useQuery({
    queryKey: ['workspace', nonprofitId, 'philJobs', 'philPage'],
    queryFn: async () => {
      const result = await agentTaskFeed.listAgentJobs(nonprofitId);
      if (result.error) throw result.error;
      return result.data;
    },
    enabled: Boolean(nonprofitId),
    refetchInterval: BACKSTOP_REFETCH_MS,
    refetchIntervalInBackground: false,
  });

  const guardrailsQueryKey = useMemo(
    () => ['workspace', nonprofitId, 'philGuardrails', 'philPage'] as const,
    [nonprofitId],
  );
  const guardrailsQuery = useQuery({
    queryKey: guardrailsQueryKey,
    queryFn: async () => {
      const result = await intelligenceApi.getPhilGuardrails(nonprofitId);
      if (result.error || !result.data) {
        throw result.error ?? new Error('Phil guardrails did not load.');
      }
      return result.data;
    },
    enabled: Boolean(nonprofitId),
    retry: false,
  });

  const saveGuardrails = useCallback(
    async (patch: PhilGuardrailsPatch): Promise<boolean> => {
      if (!nonprofitId) return false;
      setSavingGuardrails(true);
      setSaveGuardrailsError(null);
      try {
        const result = await intelligenceApi.updatePhilGuardrails({ nonprofitId, ...patch });
        if (result.error || !result.data) {
          setSaveGuardrailsError(result.error?.message ?? SAVE_GUARDRAILS_ERR);
          return false;
        }
        queryClient.setQueryData(guardrailsQueryKey, result.data);
        return true;
      } catch (err) {
        setSaveGuardrailsError(err instanceof Error ? err.message : SAVE_GUARDRAILS_ERR);
        return false;
      } finally {
        setSavingGuardrails(false);
      }
    },
    [guardrailsQueryKey, nonprofitId, queryClient],
  );

  const cancelJob = useCallback(
    async (jobId: string): Promise<void> => {
      if (!nonprofitId || !jobId) return;
      setCancellingJobId(jobId);
      setCancelJobError(null);
      try {
        const result = await intelligenceApi.cancelPhilJob({ nonprofitId, jobId });
        if (result.error || !result.data) {
          setCancelJobError(result.error?.message ?? CANCEL_JOB_ERR);
          return;
        }
        ledger.refetch();
        void jobs.refetch();
      } catch (err) {
        setCancelJobError(err instanceof Error ? err.message : CANCEL_JOB_ERR);
      } finally {
        setCancellingJobId(null);
      }
    },
    [jobs, ledger, nonprofitId],
  );

  const readable = canReadTurnLog(team, userId, getTeamRoleTier);
  const isAdminViewer = readable || Boolean(isAdminOrFounder);
  const listConvs = (intelligenceApi as { listConversations?: ListConvsFn }).listConversations;
  const canListConversations = Boolean(nonprofitId && userId) && typeof listConvs === 'function';
  const conversationsQuery = useQuery({
    queryKey: ['workspace', nonprofitId, userId, 'philConversations', 'philPage'],
    queryFn: async () => {
      if (!listConvs || !userId) return [];
      const res = await listConvs(nonprofitId, userId, 'phil');
      if (res.error) throw res.error;
      return normalizePhilConversations(res.data);
    },
    enabled: canListConversations,
    staleTime: BACKSTOP_REFETCH_MS,
  });

  const turns = useInfiniteQuery({
    queryKey: ['workspace', nonprofitId, 'philTurns', 'philPage'],
    queryFn: async ({ pageParam }: { pageParam: string | null }) => {
      const result = await philTranscriptsApi.listOrgTranscripts({
        nonprofitId,
        limit: ACTIVITY_PAGE_SIZE,
        before: pageParam,
      });
      if (result.error) throw result.error;
      return result.data ?? [];
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last: PhilTranscriptRow[]) =>
      last.length === ACTIVITY_PAGE_SIZE ? (last[last.length - 1]?.createdAt ?? null) : null,
    enabled: Boolean(nonprofitId) && readable,
  });

  const agentAccess = useQuery({
    queryKey: ['workspace', nonprofitId, 'philAgentAccess', 'philPage'],
    queryFn: async () => {
      const result = await intelligenceApi.getAgentAccess(nonprofitId);
      if (result.error || !result.data) throw result.error ?? new Error('No agent access state');
      return result.data.enabled;
    },
    enabled: Boolean(nonprofitId),
    retry: false,
  });

  const agentKeys = useQuery({
    queryKey: ['workspace', nonprofitId, 'philAgentKeys', 'philPage'],
    queryFn: async () => {
      const result = await intelligenceApi.listPhilApiKeys(nonprofitId);
      if (result.error) throw result.error;
      return countLiveKeys(result.data);
    },
    enabled: Boolean(nonprofitId) && Boolean(isAdminOrFounder) && agentAccess.data === true,
    retry: false,
  });

  const working = useMemo(
    () => buildWorkingRows(ledger.running, jobs.data ?? []),
    [ledger.running, jobs.data],
  );
  const rows = useMemo(
    () => buildActivityRows(turns.data?.pages.flat() ?? [], team, userId),
    [team, turns.data, userId],
  );
  const textOnPlan =
    typeof meetsTierRequirement === 'function' ? meetsTierRequirement('pro') : null;
  const doors = buildDoors({
    textOnPlan,
    agentAccess: agentAccess.data ?? null,
    agentKeys: agentKeys.data ?? null,
  });

  const ledgerState: LedgerState = ledger.loading
    ? { kind: 'loading' }
    : ledger.error
      ? { kind: 'error' }
      : { kind: 'ready', waiting: ledger.needsApproval.length, working: ledger.running.length };

  return {
    ledger: ledgerState,
    waiting: ledger.needsApproval,
    working,
    retryLedger: ledger.refetch,
    jobControl: {
      canCancel: canControl,
      cancellingJobId,
      error: cancelJobError,
      cancel: cancelJob,
    },
    guardrails: {
      loading: guardrailsQuery.isLoading,
      error: guardrailsQuery.isError,
      canEdit: canControl,
      saving: savingGuardrails,
      saveError: saveGuardrailsError,
      state: guardrailsQuery.data ?? null,
      retry: () => void guardrailsQuery.refetch(),
      save: saveGuardrails,
    },
    log: {
      readable,
      rows,
      loading: readable && turns.isLoading,
      error: turns.isError,
      hasMore: Boolean(turns.hasNextPage),
      loadingMore: turns.isFetchingNextPage,
      loadMore: () => void turns.fetchNextPage(),
      retry: () => void turns.refetch(),
    },
    conversations: {
      rows: conversationsQuery.data ?? [],
      loading: canListConversations && conversationsQuery.isLoading,
      error: conversationsQuery.isError,
      retry: () => void conversationsQuery.refetch(),
    },
    doors,
    // Until the per-door last-turn read lands, every tile says "No data yet".
    channelUsage: readable ? { kind: 'unavailable' } : { kind: 'restricted' },
    reach: buildReachGroups(countActiveSeats(team), textOnPlan),
    openTab: (tabId: string) => setDashboardTab?.(tabId),
    nonprofitId,
    userId,
    isAdminViewer,
    team,
    textOnPlan,
  };
}
