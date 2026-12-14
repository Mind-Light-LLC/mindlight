/**
 * Data reads, pure projections, and receipt-gated mutations for the two
 * governance Memory cards: Phil wants to save (`confirm`) and House rules (`rules`).
 */
import { useCallback, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { capabilityRoutesApi, intelligenceApi } from '@api';
import { useToast } from '@components/ui/Toast';
import { useAuth } from '@contexts/AuthContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { askPhilDoor, emptyCardState, type CardState } from '@features/widgets';
import { hubForgetMemory, hubUpdateMemoryEntry } from '../../../hubMutations';
import { classifyMemoryFacet } from '../../../memories/memoryFacets';
import type { MemoryEntry } from '../../../types';
import { formatRoutingRules } from '../../../useKnowledgeHubController';
import { useMemoryPageData, type MemoryRead, type MemoryReadState } from '../../memoryPageData';
import { persistRuleActiveToggle } from '../../workbench/memoryWorkbenchActions';

export const CONFIRM_EMPTY_MESSAGE =
  'Nothing waiting to confirm. What Phil hears in Chats waits here until you save it.';
export const CONFIRM_WHEN = 'Heard in Chats. Nothing is kept until you save it.';
export const HOUSE_RULES_EMPTY_MESSAGE =
  'The words your organization uses and avoids, and what Phil must never save, are not set yet.';
export const HOUSE_RULES_WHEN = 'From Memory and Team routing';

const STALE_MS = 30_000;
const EXCLUDED_RULE_STATUSES = new Set(['candidate', 'forgotten', 'superseded']);

const hasContent = (entry: MemoryEntry): boolean =>
  typeof entry.id === 'string' &&
  entry.id.trim().length > 0 &&
  typeof entry.content === 'string' &&
  entry.content.trim().length > 0;

export function filterCandidateMemories(entries: readonly MemoryEntry[]): MemoryEntry[] {
  return entries.filter(
    (entry) =>
      hasContent(entry) && (entry.status ?? 'candidate').trim().toLowerCase() === 'candidate',
  );
}

export function filterWorkingRules(entries: readonly MemoryEntry[]): MemoryEntry[] {
  return entries.filter((entry) => {
    if (!hasContent(entry)) return false;
    const status = (entry.status ?? '').trim().toLowerCase();
    return !EXCLUDED_RULE_STATUSES.has(status) && classifyMemoryFacet(entry) === 'working';
  });
}

export function formatCapabilityLabel(capabilityKey: string): string {
  const cleaned = capabilityKey.trim().replace(/[_-]+/g, ' ');
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : 'Routing';
}

export function houseRulesFace(
  workingRules: readonly MemoryEntry[],
  routingRules: ReadonlyArray<{ key: string; text: string }>,
): { firstRule: string; total: number } | null {
  const total = workingRules.length + routingRules.length;
  const firstRule = workingRules[0]?.content?.trim() || routingRules[0]?.text.trim() || '';
  return total > 0 && firstRule ? { firstRule, total } : null;
}

export function candidateCardState(read: MemoryRead<MemoryEntry[]>): CardState {
  if (read.state === 'loading') return { status: 'loading' };
  if (read.state === 'failed') return { status: 'error', retry: read.retry };
  return read.value.length === 0
    ? emptyCardState({
        title: 'Nothing for Phil to save',
        message: CONFIRM_EMPTY_MESSAGE,
        action: askPhilDoor(
          'Open Phil',
          'What from our recent conversations should we save to the record?',
        ),
      })
    : { status: 'ready' };
}

const queryState = (
  enabled: boolean,
  q: { isPending: boolean; isError: boolean },
): MemoryReadState =>
  !enabled ? 'ready' : q.isError ? 'failed' : q.isPending ? 'loading' : 'ready';

export function useCandidateMemories() {
  const ws = useWorkspace() as { nonprofitId?: unknown };
  const nonprofitId = typeof ws.nonprofitId === 'string' ? ws.nonprofitId.trim() : '';
  const auth = useAuth() as { user?: { id?: unknown } | null };
  const currentUserId = typeof auth.user?.id === 'string' ? auth.user.id : null;
  const pageData = useMemoryPageData();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);

  const currentMember = useMemo(
    () =>
      currentUserId
        ? (pageData.team.value.find((member) => member.profile_id === currentUserId) ?? null)
        : null,
    [currentUserId, pageData.team.value],
  );

  const enabled = nonprofitId.length > 0;
  const query = useQuery({
    queryKey: ['workspace', nonprofitId, 'memory', 'candidates'],
    queryFn: async () => {
      const result = await intelligenceApi.listMemoryEntries(nonprofitId, {
        assistantKey: 'phil',
        status: 'candidate',
        limit: 100,
      });
      if (result.error) throw result.error;
      return filterCandidateMemories((result.data ?? []) as MemoryEntry[]);
    },
    enabled,
    staleTime: STALE_MS,
  });

  const reload = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['workspace', nonprofitId, 'memory'] });
  }, [queryClient, nonprofitId]);

  const approveCandidate = useCallback(
    async (id: string, payload: Record<string, unknown>, successMsg: string): Promise<boolean> => {
      setBusyId(id);
      try {
        await hubUpdateMemoryEntry({
          id,
          payload,
          entries: query.data ?? [],
          nonprofitId: nonprofitId || undefined,
          currentUserId,
          currentMember,
          reload,
        });
        toast.success(successMsg);
        return true;
      } catch {
        toast.error('Could not save this note. Nothing was changed.');
        return false;
      } finally {
        setBusyId(null);
      }
    },
    [currentMember, currentUserId, nonprofitId, query.data, reload, toast],
  );

  const saveCandidate = useCallback(
    async (id: string) => {
      await approveCandidate(
        id,
        { status: 'approved', approved_by: currentUserId },
        'Saved to your organization memory.',
      );
    },
    [approveCandidate, currentUserId],
  );

  const editAndSaveCandidate = useCallback(
    async (id: string, nextContent: string): Promise<boolean> => {
      const trimmed = nextContent.trim();
      if (!trimmed) {
        toast.error('Enter note text before saving.');
        return false;
      }
      return approveCandidate(
        id,
        { content: trimmed, status: 'approved', approved_by: currentUserId },
        'Edited and saved to your organization memory.',
      );
    },
    [approveCandidate, currentUserId, toast],
  );

  const skipCandidate = useCallback(
    async (id: string) => {
      setBusyId(id);
      try {
        await hubForgetMemory({ id, entries: query.data ?? [], reload });
        toast.success('Skipped.');
      } catch {
        toast.error('Could not skip this note. Nothing was changed.');
      } finally {
        setBusyId(null);
      }
    },
    [query.data, reload, toast],
  );

  const read: MemoryRead<MemoryEntry[]> = {
    state: queryState(enabled, query),
    value: query.data ?? [],
    retry: () => void query.refetch(),
  };

  return { read, busyId, saveCandidate, skipCandidate, editAndSaveCandidate };
}

export function useHouseRulesData() {
  const ws = useWorkspace() as { nonprofitId?: unknown; isAdminOrFounder?: unknown };
  const nonprofitId = typeof ws.nonprofitId === 'string' ? ws.nonprofitId.trim() : '';
  const canManage = Boolean(ws.isAdminOrFounder);
  const pageData = useMemoryPageData();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pausedOverrides, setPausedOverrides] = useState<Record<string, boolean>>({});

  const enabled = nonprofitId.length > 0;
  const entriesQuery = useQuery({
    queryKey: ['workspace', nonprofitId, 'memory', 'entries'],
    queryFn: async () => {
      const result = await intelligenceApi.listMemoryEntries(nonprofitId, { limit: 100 });
      if (result.error) throw result.error;
      return (result.data ?? []) as MemoryEntry[];
    },
    enabled,
    staleTime: STALE_MS,
  });

  const routingQuery = useQuery({
    queryKey: ['workspace', nonprofitId, 'memory', 'routing'],
    queryFn: async () => {
      const result = await capabilityRoutesApi.load(nonprofitId);
      if (result.error) throw result.error;
      return result.data ?? null;
    },
    enabled,
    staleTime: STALE_MS,
  });

  const workingRules = useMemo(
    () => filterWorkingRules(entriesQuery.data ?? []),
    [entriesQuery.data],
  );
  const routingRules = useMemo(
    () => formatRoutingRules(routingQuery.data ?? null, pageData.team.value),
    [routingQuery.data, pageData.team.value],
  );

  const reload = useCallback(async () => {
    await queryClient.invalidateQueries({
      queryKey: ['workspace', nonprofitId, 'memory', 'entries'],
    });
  }, [queryClient, nonprofitId]);

  const forgetRule = useCallback(
    async (id: string) => {
      setBusyId(id);
      try {
        await hubForgetMemory({ id, entries: entriesQuery.data ?? [], reload });
        toast.success('House rule forgotten.');
      } catch {
        toast.error('Could not forget this rule. Nothing was changed.');
      } finally {
        setBusyId(null);
      }
    },
    [entriesQuery.data, reload, toast],
  );

  const pausedIds = useMemo(() => {
    const next = new Set<string>();
    for (const entry of workingRules) {
      const override = pausedOverrides[entry.id];
      const isPaused =
        override !== undefined
          ? override
          : (entry.status ?? '').trim().toLowerCase() === 'inactive' ||
            entry.structured_payload?.active === false;
      if (isPaused) next.add(entry.id);
    }
    return next;
  }, [pausedOverrides, workingRules]);

  const toggleRuleActive = useCallback(
    async (entry: MemoryEntry) => {
      const wasPaused = pausedIds.has(entry.id);
      const nextActive = wasPaused;
      setPausedOverrides((prev) => ({ ...prev, [entry.id]: !nextActive }));
      setBusyId(entry.id);
      try {
        const outcome = await persistRuleActiveToggle({ entry, nextActive });
        if (!outcome.ok) {
          setPausedOverrides((prev) => ({ ...prev, [entry.id]: wasPaused }));
          toast.error(outcome.errorMessage ?? 'Could not update rule state.');
          return;
        }
        toast.success(nextActive ? 'House rule marked active.' : 'House rule paused.');
        await reload();
      } finally {
        setBusyId(null);
      }
    },
    [pausedIds, reload, toast],
  );

  const state: MemoryReadState = !enabled
    ? 'ready'
    : entriesQuery.isError || routingQuery.isError
      ? 'failed'
      : entriesQuery.isPending || routingQuery.isPending
        ? 'loading'
        : 'ready';

  const read: MemoryRead<MemoryEntry[]> = {
    state,
    value: workingRules,
    retry: () => {
      void entriesQuery.refetch();
      void routingQuery.refetch();
    },
  };

  return {
    read,
    workingRules,
    routingRules,
    canManage,
    busyId,
    forgetRule,
    pausedIds,
    toggleRuleActive,
  };
}
