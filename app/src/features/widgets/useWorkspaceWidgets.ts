import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { taskRunsApi, widgetLayoutApi, workspacePageApi } from '@api';
import type { WidgetBuilderDrawerProps } from '@features/widget-builder';
import type {
  NextDecisionState,
  PageActionResult,
  PageActions,
  SavedPagesState,
  SavedWorkspacePage,
} from '@features/workspace-pages';
import { LAYOUT_TAB, taskInstallIds, toWidgetViews } from './widgetAdapter';
import type { WidgetPlanMeta } from './widgetComposeClient';
import { LEVEL_LABEL } from './widgetCopy';
import type { WidgetGridState } from './WidgetGrid';
import type { WidgetAllowance, WidgetLevel, WidgetWorkspace } from './widgetTypes';

const WIDGETS_STALE_MS = 60_000;

export type WidgetDestination = WidgetBuilderDrawerProps['pages'][number];

export interface WorkspaceWidgetsData {
  state: WidgetGridState;
  allowance: WidgetAllowance | null;
  refetch: () => void;
}

export interface WorkspaceAllowanceMeta {
  includedUnits?: number | null;
  planName?: string | null;
  pageId?: string | null;
}

export interface WorkspacePagesController {
  selectedPageId: string | null;
  setSelectedPageId: (pageId: string | null) => void;
  pages: SavedPagesState;
  destinationPages: readonly WidgetDestination[];
  nextDecision: NextDecisionState;
  actions: PageActions;
}

/**
 * The grid's reads, run only while `enabled` and an organization id is present.
 *
 * Layout and runs are one query: a card is only drawn once its latest run is known,
 * so a result never appears a beat after its card and a failed run read shows as the
 * grid's error rather than as cards claiming Phil never ran them.
 */
export function useWorkspaceWidgets(
  nonprofitId: string,
  workspace: WidgetWorkspace,
  enabled: boolean,
  allowanceMeta?: WorkspaceAllowanceMeta,
): WorkspaceWidgetsData {
  const tab = LAYOUT_TAB[workspace];
  const pageId = allowanceMeta?.pageId ?? null;
  const live = enabled && nonprofitId.length > 0;

  const grid = useQuery({
    queryKey:
      pageId === null
        ? ['workspace', nonprofitId, 'widgets', tab]
        : ['workspace', nonprofitId, 'widgets', tab, pageId],
    queryFn: async () => {
      const layout =
        pageId !== null && typeof widgetLayoutApi.listForPage === 'function'
          ? await widgetLayoutApi.listForPage(nonprofitId, tab, pageId)
          : await widgetLayoutApi.listForTab(nonprofitId, tab);
      if (layout.error) throw layout.error;
      const installs = layout.data ?? [];
      const ids = taskInstallIds(installs);
      if (ids.length === 0) return toWidgetViews(installs, {});
      const runs = await taskRunsApi.latestForInstalls(ids);
      if (runs.error) throw runs.error;
      return toWidgetViews(installs, runs.data ?? {});
    },
    enabled: live,
    staleTime: WIDGETS_STALE_MS,
    retry: 1,
  });

  const used = useQuery({
    queryKey: ['workspace', nonprofitId, 'widgetAllowance'],
    queryFn: async () => {
      const result = await taskRunsApi.monthlyCountedUnits(nonprofitId);
      if (result.error) throw result.error;
      return result.data ?? 0;
    },
    enabled: live,
    staleTime: WIDGETS_STALE_MS,
    retry: 1,
  });

  const allowance: WidgetAllowance | null = used.isSuccess
    ? {
        usedUnits: used.data,
        includedUnits: allowanceMeta?.includedUnits ?? null,
        planName: allowanceMeta?.planName ?? null,
      }
    : null;

  const state: WidgetGridState = grid.isSuccess
    ? { status: 'ready', widgets: grid.data }
    : grid.isError
      ? { status: 'error', retry: () => void grid.refetch() }
      : { status: 'loading' };

  return { state, allowance, refetch: () => void grid.refetch() };
}

export function useWidgetLevelActions(
  planMeta: WidgetPlanMeta,
  refetch: () => void,
  toast: { error: (message: string) => void; success: (message: string) => void },
) {
  const [pendingLevel, setPendingLevel] = useState<ReadonlySet<string>>(() => new Set());
  const onSetLevel = useCallback(
    async (installId: string, level: WidgetLevel) => {
      if (!planMeta.canUseLevel(level)) {
        toast.error(
          `Phil cannot use ${LEVEL_LABEL[level]} on the ${planMeta.planLabel || 'Free'} plan. Upgrade to unlock higher autonomy.`,
        );
        return;
      }
      setPendingLevel((current) => new Set(current).add(installId));
      try {
        const outcome = await widgetLayoutApi.setLevel(installId, level);
        if (outcome.error) toast.error(`Phil could not change the level: ${outcome.error.message}`);
        else {
          toast.success(`Phil now runs this task at ${LEVEL_LABEL[level]}.`);
          refetch();
        }
      } catch {
        toast.error('Phil could not change the level. Nothing was changed.');
      } finally {
        setPendingLevel((current) => {
          const next = new Set(current);
          next.delete(installId);
          return next;
        });
      }
    },
    [planMeta, refetch, toast],
  );
  return { pendingLevel, onSetLevel };
}

function deriveNextDecision(gridState: WidgetGridState): NextDecisionState {
  if (gridState.status === 'loading') return { status: 'loading' };
  if (gridState.status === 'error') return { status: 'error', retry: gridState.retry };
  const candidate = gridState.widgets.find(
    (widget) =>
      widget.kind === 'task' &&
      Boolean(widget.latestRun) &&
      (widget.latestRun?.status === 'awaiting_approval' || widget.latestRun?.status === 'failed'),
  );
  if (!candidate || candidate.kind !== 'task' || !candidate.latestRun) {
    return { status: 'empty' };
  }
  return {
    status: 'ready',
    decision: {
      title: candidate.title,
      detail: candidate.latestRun.summary ?? 'This task needs your review.',
      actionLabel:
        candidate.latestRun.status === 'awaiting_approval' ? 'Review approval' : 'Inspect task',
      onOpen: () => {
        if (typeof document === 'undefined') return;
        document
          .getElementById(`widget-${candidate.installId}`)
          ?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      },
    },
  };
}

export function useWorkspacePages(
  nonprofitId: string,
  workspace: WidgetWorkspace,
  enabled: boolean,
  gridState: WidgetGridState,
  selectedPageId: string | null,
  setSelectedPageId: (pageId: string | null) => void,
): WorkspacePagesController {
  const tab = LAYOUT_TAB[workspace];
  const live = enabled && nonprofitId.trim().length > 0;
  const canListPages = typeof workspacePageApi?.list === 'function';

  const query = useQuery({
    queryKey: ['workspace', nonprofitId, 'workspacePages', tab],
    queryFn: async (): Promise<readonly SavedWorkspacePage[]> => {
      if (!canListPages) return [];
      const result = await workspacePageApi.list(nonprofitId, tab);
      if (result.error) throw result.error;
      return (result.data ?? []).map((page) => ({
        id: page.id,
        title: page.title,
        pinned: page.pinned,
      }));
    },
    enabled: live && canListPages,
    staleTime: WIDGETS_STALE_MS,
    retry: 1,
  });

  const refetchPages = useCallback(() => {
    void query.refetch();
  }, [query]);

  const create = useCallback(
    async (title: string): Promise<PageActionResult> => {
      if (typeof workspacePageApi?.create !== 'function') {
        return { ok: false, error: 'Page creation is unavailable right now.' };
      }
      const res = await workspacePageApi.create(nonprofitId, tab, title);
      if (res.error || !res.data) {
        return { ok: false, error: res.error?.message ?? 'The page could not be created.' };
      }
      refetchPages();
      setSelectedPageId(res.data.id);
      return { ok: true };
    },
    [nonprofitId, refetchPages, tab],
  );

  const rename = useCallback(
    async (pageId: string, title: string): Promise<PageActionResult> => {
      if (typeof workspacePageApi?.rename !== 'function') {
        return { ok: false, error: 'Page renaming is unavailable right now.' };
      }
      const res = await workspacePageApi.rename(pageId, title);
      if (res.error) {
        return { ok: false, error: res.error.message || 'The page could not be renamed.' };
      }
      refetchPages();
      return { ok: true };
    },
    [refetchPages],
  );

  const pin = useCallback(
    async (pageId: string, pinned: boolean): Promise<PageActionResult> => {
      if (typeof workspacePageApi?.pin !== 'function') {
        return { ok: false, error: 'Page pinning is unavailable right now.' };
      }
      const res = await workspacePageApi.pin(pageId, pinned);
      if (res.error) {
        return { ok: false, error: res.error.message || 'The page could not be updated.' };
      }
      refetchPages();
      return { ok: true };
    },
    [refetchPages],
  );

  const archive = useCallback(
    async (pageId: string): Promise<PageActionResult> => {
      if (typeof workspacePageApi?.archive !== 'function') {
        return { ok: false, error: 'Page archiving is unavailable right now.' };
      }
      const res = await workspacePageApi.archive(pageId);
      if (res.error) {
        return { ok: false, error: res.error.message || 'The page could not be archived.' };
      }
      if (selectedPageId === pageId) setSelectedPageId(null);
      refetchPages();
      return { ok: true };
    },
    [refetchPages, selectedPageId],
  );

  const savedList = useMemo(() => query.data ?? [], [query.data]);
  const pages: SavedPagesState = query.isError
    ? { status: 'error', retry: refetchPages }
    : { status: 'ready', pages: savedList };

  const destinationPages = useMemo<readonly WidgetDestination[]>(
    () => savedList.map((page) => ({ id: page.id, title: page.title })),
    [savedList],
  );

  const nextDecision = useMemo(() => deriveNextDecision(gridState), [gridState]);
  const actions = useMemo<PageActions>(
    () => ({ create, rename, pin, archive }),
    [archive, create, pin, rename],
  );

  return {
    selectedPageId,
    setSelectedPageId,
    pages,
    destinationPages,
    nextDecision,
    actions,
  };
}
