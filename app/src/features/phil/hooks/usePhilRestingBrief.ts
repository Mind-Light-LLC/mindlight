import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { agentTaskFeed, loadViewerTeamMemberId } from '@api';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import {
  deriveHomeBrief,
  deriveNeedsYouItems,
  toPhilApprovalInboxRow,
  type NeedsYouItem,
} from '@lib/needsYou';

/**
 * Phil's resting-state brief: what is already waiting on this viewer, computed
 * before they type anything.
 *
 * WHAT THIS REVIVES. Every derivation below already existed, was tested, and was
 * mounted NOWHERE: `deriveNeedsYouItems` ranks the inbox, `deriveHomeBrief`
 * writes its one-line headline, `toPhilApprovalInboxRow` narrows a raw
 * `phil_work_items` row to the shape the ranker wants, and its docblock names
 * the Edge `workItemBridge` as the contract it follows. `HomeNeedsYouInbox` and
 * `HomeBriefBanner` rendered it, were never mounted, and are deleted. This hook
 * is the composition that was missing, not new machinery.
 *
 * SCOPE, AND WHY IT IS NARROW. Only the `approval` band is read here, because
 * only the approval band has a live governed read (`agentTaskFeed`). The other
 * four sources the ranker accepts (deadlines, teammate tasks, Phil tasks,
 * suggested edits) have NO fetch: `useHomeInboxSources.ts` is 42 lines of
 * docblock, a label map, an unused helper and a type, and the hook its filename
 * promises does not exist. Passing them as empty arrays is the honest reading of
 * what the product can currently prove, and the ranker's own contract allows it.
 * A brief that invented the other four would be exactly the fabrication the
 * inbox's "never fabricates a number" rule forbids.
 *
 * The approval band is also the one that matters most here: these are the
 * actions PHIL staged, so Phil's own window is where a person should meet them.
 *
 * READ-ONLY. No writes, no model call. RLS does the tenant scoping inside
 * `agentTaskFeed`; this adds only the `pending_approval` filter. Nothing read
 * here depends on tier, payment, or partnership.
 */

/** Cap on rows rendered at rest. The resting state is a doorway, not the ledger. */
const RESTING_ITEM_CAP = 4;

/**
 * Shared with the agent-task ledger's realtime bus contract
 * (`['workspace', <id>, 'philWorkItems', ...]`), so a committed change to
 * `phil_work_items` invalidates this too. The leaf differs from the ledger's so
 * neither feature owns the other's cache entry.
 */
const QUERY_KEY_LEAF = 'philRestingBrief';

/** Backstop refetch, tab-visible only, matching the ledger's own interval. */
const BACKSTOP_REFETCH_MS = 15_000;

export interface PhilRestingBriefState {
  /** One humanized line naming what is waiting, or the all-clear. */
  headline: string;
  /** True when nothing is pending; drives the calm resting copy. */
  allClear: boolean;
  /** The ranked items, already capped for the resting surface. */
  items: NeedsYouItem[];
  /** Total pending count before the cap, so the surface can say "and 3 more". */
  totalCount: number;
  loading: boolean;
  /** True when the read failed. The surface falls back to its purpose copy. */
  error: boolean;
}

export function usePhilRestingBrief(cap: number = RESTING_ITEM_CAP): PhilRestingBriefState {
  const { nonprofit } = useWorkspaceData();
  const nonprofitId = nonprofit?.id ?? '';

  // The viewer's own `nonprofit_team.id`, resolved separately because the route
  // names a TEAM MEMBER while `assigned_to` names a PROFILE. Its own query key
  // so it caches per org and is not refetched with the work items.
  const viewerQuery = useQuery({
    queryKey: ['workspace', nonprofitId, 'viewerTeamMemberId'],
    queryFn: () => loadViewerTeamMemberId(nonprofitId),
    enabled: Boolean(nonprofitId),
    staleTime: 5 * 60_000,
  });
  const viewerTeamMemberId = viewerQuery.data ?? null;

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

  const approvals = useMemo(() => {
    const rows = query.data ?? [];
    return rows
      .filter((row) => row.status === 'pending_approval')
      .map((row) =>
        toPhilApprovalInboxRow(
          {
            id: row.id,
            title: row.title,
            description: row.description,
            created_at: row.created_at,
            approval_route: row.approval_route,
          },
          viewerTeamMemberId,
        ),
      )
      .filter((row): row is NonNullable<typeof row> => row !== null);
  }, [query.data, viewerTeamMemberId]);

  const ranked = useMemo(
    () =>
      deriveNeedsYouItems({
        approvals,
        philTasks: [],
        suggestedEdits: [],
        deadlines: [],
      }),
    [approvals],
  );

  // The viewer read gates loading too: rendering the brief before it resolves
  // would show every approval as unrouted for a frame, i.e. tell the person
  // nothing is theirs and then silently change its mind.
  const loading = Boolean(nonprofitId) && (query.isLoading || viewerQuery.isLoading);

  const brief = useMemo(() => deriveHomeBrief({ items: ranked, loading }), [ranked, loading]);

  return {
    headline: brief.headline,
    allClear: brief.allClear,
    items: ranked.slice(0, Math.max(cap, 0)),
    totalCount: ranked.length,
    loading,
    error: query.isError,
  };
}
