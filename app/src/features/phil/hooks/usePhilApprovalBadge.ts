import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { agentTaskFeed, loadViewerTeamMemberId } from '@api';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { isRoutedToViewer } from '@lib/approvalRoute';

/**
 * How many approvals are waiting, for the workspace rail.
 *
 * WHAT THIS CLOSES. The 2026-09-03 approval-chain audit found the spine
 * enforced and nothing on top of it: approval is org-scoped, routing is never
 * enforced, and NOTHING notifies. `usePhilRestingBrief` closed the last part
 * halfway, by naming what is waiting in Phil's own resting state. That only
 * reaches a person who has already opened Phil and is looking at an empty
 * conversation, which is precisely the person who did not need telling.
 *
 * This is the other half: the same server truth, on the rail, visible from
 * every tab without opening anything.
 *
 * WHY NOT THE BADGE SPINE THAT ALREADY EXISTS. `WorkspacePhilSignalsContext`
 * looks like the answer and is not. Its counts live in `sessionStorage`, are
 * bumped only by client code that already knows something happened, and reset
 * with the tab. Nothing server-side has ever fed it, so it can report a nudge
 * this browser caused and can never report an approval routed from anywhere
 * else. `SceneRail` sums it with a real `badges` prop, and until now that prop
 * carried exactly one entry (`donors`). This adds the second, and it is a
 * database read, not a local counter.
 *
 * ONE FETCH, NOT TWO. Both query keys are byte-identical to the ones
 * `usePhilRestingBrief` uses, so where Phil is mounted react-query serves both
 * from the same request and the rail costs nothing. On the tabs where Phil is
 * not mounted, this is the only reader and it polls on the ledger's own 15s
 * backstop.
 *
 * WHAT THE NUMBER MEANS. The count is every `pending_approval` item in the
 * workspace, because approval is org-scoped TODAY: any member can approve any
 * pending item, so every one of them is genuinely actionable by whoever is
 * looking. `routedToViewer` is reported separately and never folded into the
 * total, because "3 waiting" and "1 of them is yours" are different claims and
 * `lib/approvalRoute` exists to stop the second being asserted without
 * evidence. When routing is finally enforced, the total narrows and this hook's
 * shape does not have to change.
 *
 * READ-ONLY. No writes, no model call. RLS scopes the tenant inside
 * `agentTaskFeed`; this adds only the status filter.
 */

/** Backstop refetch, tab-visible only. Matches the agent-task ledger's interval. */
const BACKSTOP_REFETCH_MS = 15_000;

/**
 * Shared with `usePhilRestingBrief`, deliberately. A different leaf here would
 * double the request on every tab where Phil is mounted.
 */
const QUERY_KEY_LEAF = 'philRestingBrief';

export interface PhilApprovalBadgeState {
  /** Pending approvals in this workspace. 0 while loading or on error. */
  count: number;
  /** How many of those name this viewer as the approver. Never added to `count`. */
  routedToViewer: number;
  loading: boolean;
  /** True when the read failed. The rail then shows no badge rather than a zero. */
  error: boolean;
}

export function usePhilApprovalBadge(): PhilApprovalBadgeState {
  const { nonprofit } = useWorkspaceData();
  const nonprofitId = nonprofit?.id ?? '';

  const viewerQuery = useQuery({
    queryKey: ['workspace', nonprofitId, 'viewerTeamMemberId'],
    queryFn: () => loadViewerTeamMemberId(nonprofitId),
    enabled: Boolean(nonprofitId),
    staleTime: 5 * 60_000,
  });

  const query = useQuery({
    queryKey: ['workspace', nonprofitId, 'philWorkItems', QUERY_KEY_LEAF],
    queryFn: async () => {
      const result = await agentTaskFeed.listAgentWorkItems(nonprofitId);
      if (result.error) throw result.error;
      return result.data;
    },
    enabled: Boolean(nonprofitId),
    refetchInterval: BACKSTOP_REFETCH_MS,
    refetchIntervalInBackground: false,
  });

  const viewerTeamMemberId = viewerQuery.data ?? null;

  return useMemo(() => {
    const pending = (query.data ?? []).filter((row) => row.status === 'pending_approval');
    return {
      count: pending.length,
      routedToViewer: pending.filter((row) =>
        isRoutedToViewer(row.approval_route, viewerTeamMemberId),
      ).length,
      loading: Boolean(nonprofitId) && query.isLoading,
      error: query.isError,
    };
  }, [query.data, query.isLoading, query.isError, viewerTeamMemberId, nonprofitId]);
}

/**
 * The rail button's tooltip. Kept here next to the counts so the two cannot
 * disagree, and written so it never claims an item is the viewer's without the
 * routing evidence to say so.
 */
export function philApprovalBadgeTitle(state: PhilApprovalBadgeState, fallback: string): string {
  if (state.error || state.count === 0) return fallback;
  const waiting = state.count === 1 ? '1 approval waiting' : `${state.count} approvals waiting`;
  if (state.routedToViewer === 0) return `${fallback} (${waiting})`;
  const yours =
    state.routedToViewer === state.count
      ? state.count === 1
        ? 'for you'
        : 'all for you'
      : `${state.routedToViewer} for you`;
  return `${fallback} (${waiting}, ${yours})`;
}
