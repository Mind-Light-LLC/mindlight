import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { DASHBOARD_TAB_PARAM } from '@lib/dashboardTabs';
import {
  DEFAULT_PHIL_PAGE_TAB,
  parsePhilPageTab,
  philPageTabAddress,
  type PhilPageTabId,
} from './philPageTabModel';

/**
 * The Phil page's active pill, kept in `?tab=` the way every workspace keeps its
 * secondary pill (`useWorkspaceSubTabNavModel`): the URL wins when it names the
 * Phil page, the route the registry hands in applies once per distinct value, and
 * memory covers the rest. Writes replace the history entry, so a run of clicks is
 * one page in the back stack.
 */
export function usePhilPageTab(routeTabId?: string | null) {
  const [params, setParams] = useSearchParams();
  const setParamsRef = useRef(setParams);
  setParamsRef.current = setParams;

  const fromUrl = parsePhilPageTab(params.get(DASHBOARD_TAB_PARAM));
  const fromRoute = parsePhilPageTab(routeTabId);
  const [memory, setMemory] = useState<PhilPageTabId>(
    () => fromUrl ?? fromRoute ?? DEFAULT_PHIL_PAGE_TAB,
  );

  const appliedRoute = useRef(routeTabId ?? null);
  useEffect(() => {
    if (appliedRoute.current === (routeTabId ?? null)) return;
    appliedRoute.current = routeTabId ?? null;
    if (fromRoute) setMemory(fromRoute);
  }, [fromRoute, routeTabId]);

  const selectTab = useCallback((tab: PhilPageTabId) => {
    setMemory(tab);
    setParamsRef.current(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set(DASHBOARD_TAB_PARAM, philPageTabAddress(tab));
        return next;
      },
      { replace: true },
    );
  }, []);

  return { tab: fromUrl ?? memory, selectTab };
}
