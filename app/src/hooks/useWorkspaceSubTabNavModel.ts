import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import {
  WORKSPACE_DEFERRED_SUB_TABS,
  filterDeferredSubTabs,
  clampActiveSubTab,
  firstVisibleSubTabId,
  shouldShowWorkspaceSubTabNav,
  type WorkspaceDeferredModule,
} from '@config/workspaceDeferredSubTabs';
import { DASHBOARD_TAB_PARAM } from '@lib/dashboardTabs';

/**
 * The one sub-tab model for every workspace body (DR-010, cell D1.5b).
 *
 * The active sub-tab lives in the URL, as `?tab=<workspace>:<subTab>`, which
 * is the same address Phil's navigate catalog and the boot deep links use. So
 * a bookmark, a shared link, a reload and a `navigate_user` card all land on
 * the same view, and the dashboard shell (`useDashboardData`) can read the
 * root workspace back out of the same value at boot.
 *
 * Until 2026-09-02 three models coexisted and this hook was only a clamp over
 * caller-owned state: Donors wrote `?dtab=<subTab>`, Events wrote
 * localStorage, Grants kept memory, and Team, Programs, Campaigns and the
 * Giving Map held a `useState` that a Phil target like `team:directory` could
 * not reach because nothing read the route param. Now the hook OWNS the state,
 * and a body's only jobs are to name its groups and render what is active.
 *
 * Three sources feed it, in this order:
 *   1. The URL, when it names THIS workspace. A value for another workspace
 *      is ignored, which is what keeps a Donors `directory` link from opening
 *      Team's `directory`.
 *   2. `routeTabId`, the full dashboard tab id the registry passes
 *      (`donors:segments`). Applied ONCE per distinct value, exactly the latch
 *      FinancialsView carried: without it, every click re-applied the route
 *      and snapped the workspace back, so a routed tab was mouse-dead.
 *   3. Memory, seeded from the two above or the default, and the only source
 *      when `bound` is false (the Donors embed inside Finance, Campaigns
 *      inside Programs: the host owns `?tab=` there and two writers on one
 *      param fight).
 *
 * Writes REPLACE the history entry. Ten clicks across a workspace are one
 * page in the back stack, not ten.
 *
 * Requires a router above it, like every dashboard body. A test renders the
 * body inside a `MemoryRouter`.
 */

type GroupShape = { id: string; children: Array<{ id: string }> };

export interface WorkspaceSubTabNavOptions {
  /** The full dashboard tab id the registry passes: `<workspace>:<subTab>`. */
  routeTabId?: string | null;
  /** Where the workspace opens with no URL and no route. First visible tab otherwise. */
  defaultSubTab?: string;
  /** Optional override (e.g. unlock funds when Operating Finance is enabled). */
  deferredOverride?: readonly string[];
  /** Retired sub-tab id -> the surface that absorbed it. See clampActiveSubTab. */
  retiredHomes?: Readonly<Record<string, string>>;
  /** Valid destinations that are deliberately absent from the bar. */
  offNavIds?: readonly string[];
  /**
   * A pre-D1.5b param this workspace used to write, read as a bare sub-tab id
   * and deleted on the next write. Donors' `dtab`.
   */
  legacyParam?: string;
  /** False when a host workspace owns the URL (an embed). Default true. */
  bound?: boolean;
}

/**
 * The sub-tab a dashboard tab id names for one workspace, or null when the id
 * is bare, belongs to another workspace, or is not a string. Only the FIRST
 * segment after the workspace is the sub-tab: `financials:spending:inbox`
 * names the `spending` sub-tab, and the pill is the body's own business.
 */
export function parseWorkspaceSubTab(
  tabId: string | null | undefined,
  workspaceId: string,
): string | null {
  if (typeof tabId !== 'string') return null;
  const trimmed = tabId.trim();
  const prefix = `${workspaceId}:`;
  if (!trimmed.startsWith(prefix)) return null;
  const sub = (trimmed.slice(prefix.length).split(':')[0] ?? '').trim();
  return sub.length > 0 ? sub : null;
}

/** The dashboard tab id for a workspace sub-tab: `donors:segments`. */
export function buildWorkspaceTabId(workspaceId: string, subTab: string): string {
  return `${workspaceId}:${subTab}`;
}

export function useWorkspaceSubTabNavModel<T extends GroupShape>(
  module: WorkspaceDeferredModule,
  groups: readonly T[],
  options: WorkspaceSubTabNavOptions = {},
) {
  const {
    routeTabId = null,
    defaultSubTab,
    deferredOverride,
    retiredHomes,
    offNavIds,
    legacyParam,
    bound = true,
  } = options;

  const [searchParams, setSearchParams] = useSearchParams();
  // `setSearchParams` changes identity with every URL change. Read it through
  // a ref so `setActiveTab` stays stable and a body can list it as an effect
  // dependency without re-running that effect on every click.
  const setSearchParamsRef = useRef(setSearchParams);
  setSearchParamsRef.current = setSearchParams;

  const deferred = deferredOverride ?? WORKSPACE_DEFERRED_SUB_TABS[module];
  const visibleGroups = useMemo(
    () => filterDeferredSubTabs([...groups], deferred),
    [groups, deferred],
  );

  const urlSubTab = bound
    ? (parseWorkspaceSubTab(searchParams.get(DASHBOARD_TAB_PARAM), module) ??
      (legacyParam ? searchParams.get(legacyParam) : null))
    : null;
  const routeSubTab = parseWorkspaceSubTab(routeTabId, module);

  const [memorySubTab, setMemorySubTab] = useState<string>(
    () => urlSubTab ?? routeSubTab ?? defaultSubTab ?? firstVisibleSubTabId(visibleGroups),
  );
  const requested = urlSubTab ?? memorySubTab;
  // Derived, never written back on its own: a URL that names something this
  // body cannot show (a retired id, or `grants:<applicationId>`, which is an
  // application and not a lens) still renders a real tab, and the URL keeps
  // the address the user or Phil actually asked for until they click.
  const activeTab = clampActiveSubTab(requested, visibleGroups, retiredHomes, offNavIds);

  const setActiveTab = useCallback(
    (id: string) => {
      setMemorySubTab(id);
      if (!bound) return;
      setSearchParamsRef.current(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set(DASHBOARD_TAB_PARAM, buildWorkspaceTabId(module, id));
          if (legacyParam) next.delete(legacyParam);
          return next;
        },
        { replace: true },
      );
    },
    [bound, legacyParam, module],
  );

  const appliedRouteRef = useRef<string | null>(null);
  useEffect(() => {
    if (!routeTabId || appliedRouteRef.current === routeTabId) return;
    appliedRouteRef.current = routeTabId;
    if (routeSubTab && routeSubTab !== requested) setActiveTab(routeSubTab);
  }, [routeTabId, routeSubTab, requested, setActiveTab]);

  const showNav = shouldShowWorkspaceSubTabNav(visibleGroups);
  return { activeTab, setActiveTab, visibleGroups, showNav };
}
