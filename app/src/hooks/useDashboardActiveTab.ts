import { useState, useEffect, useRef, useCallback, startTransition } from 'react';
import { useSearchParams } from 'react-router';

import { resolveWorkspaceId } from '@config/workspaceDescriptors';
import { getWorkspaceDescriptor } from '@config/workspaceRegistry';
import {
  DASHBOARD_TAB_PARAM,
  DEFAULT_DASHBOARD_TAB,
  isKnownStakeholderWorkspaceTab,
  normalizeDashboardTab,
  readDashboardTabParam,
  shouldMirrorDashboardTab,
} from '@lib/dashboardTabs';

const STORAGE_KEY = 'mindlight_active_dashboard_tab';

/**
 * A tab id the shell can render, or Home.
 *
 * `DashboardViewManager` renders "Module Not Found" for an id no workspace
 * descriptor answers to. That screen used to stick: the id was written to
 * localStorage and `?tab=`, so the next plain visit to /dashboard reopened it
 * (2026-09-24, the audit-trail button asked for `knowledge-hub`). Resolving
 * here, at the one place the tab is stored and restored, means a stale
 * bookmark, an old localStorage value, or a bad caller all land on Home.
 */
export function resolveKnownDashboardTab(tab?: string | null): string {
  const normalized = normalizeDashboardTab(tab);
  if (isKnownStakeholderWorkspaceTab(normalized)) return normalized;
  return getWorkspaceDescriptor(resolveWorkspaceId(normalized))
    ? normalized
    : DEFAULT_DASHBOARD_TAB;
}

/**
 * The dashboard's active tab, persisted (DR-010, cell D1.5b).
 *
 * The URL wins at boot, so a bookmark or a shared `?tab=donors:segments`
 * opens on that view; localStorage is the returning user's default when the
 * URL carries no address. Every change is written back to both.
 *
 * Lifted out of `useDashboardData` on 2026-09-02 because the URL mirror
 * pushed that hook past its line cap. It owns nothing else: identity, data
 * and the workspace bus stay where they were.
 */
export function useDashboardActiveTab() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = readDashboardTabParam(searchParams);
  const [activeTab, setActiveTabState] = useState(() =>
    resolveKnownDashboardTab(urlTab ?? localStorage.getItem(STORAGE_KEY)),
  );
  // The mirror effect below depends on `activeTab` ONLY. Reading the current
  // params and setter through a ref keeps a sub-tab click (which rewrites the
  // same param from inside the workspace) from re-running it and snapping the
  // URL back to the bare root.
  const searchRef = useRef({ searchParams, setSearchParams });
  searchRef.current = { searchParams, setSearchParams };
  const prevUrlTabRef = useRef(urlTab);

  useEffect(() => {
    const prevUrlTab = prevUrlTabRef.current;
    prevUrlTabRef.current = urlTab;
    if (!urlTab || urlTab === prevUrlTab) return;
    const resolved = resolveKnownDashboardTab(urlTab);
    setActiveTabState((currentTab) => (currentTab === resolved ? currentTab : resolved));
  }, [urlTab]);

  const setActiveTab = useCallback((nextTab: unknown) => {
    startTransition(() => {
      setActiveTabState((currentTab) => {
        const resolvedTab =
          typeof nextTab === 'function'
            ? (nextTab as (t: string) => string)(currentTab)
            : (nextTab as string);
        return resolveKnownDashboardTab(resolvedTab);
      });
    });
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, activeTab);
    const { searchParams: current, setSearchParams: write } = searchRef.current;
    if (!shouldMirrorDashboardTab(current.get(DASHBOARD_TAB_PARAM), activeTab)) return;
    // Replace, never push: moving between workspaces is one page in the back
    // stack, and the sub-tab hooks replace for the same reason.
    write(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set(DASHBOARD_TAB_PARAM, activeTab);
        return next;
      },
      { replace: true },
    );
  }, [activeTab]);

  return { activeTab, setActiveTab };
}
