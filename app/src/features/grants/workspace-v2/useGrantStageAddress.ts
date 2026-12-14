import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { DASHBOARD_TAB_PARAM } from '@lib/dashboardTabs';
import { DEFAULT_STAGE, normalizeGrantStage, type GrantStage } from './grant/grantStageModel';
import { parseSelectionFromTab } from './useGrantWorkspaceV2';

/**
 * The open grant's stage, in the URL (DASHBOARD_CONTRACT C8, cell D1.5c).
 *
 * An open application shows `StageProgressRail`, seven stages of one record.
 * Until 2026-09-02 the stage was a `useState` inside `GrantScreen`: the third
 * tab model in a workspace that had just been reduced to one, and the one
 * layer of Grants navigation that no bookmark, reload or Phil target could
 * name. The rail is the SECONDARY nav on the grant screen (the lens strip
 * leaves the screen when an application opens, so rail, stage, body is three
 * layers, not four), and the secondary nav's active tab belongs in the address
 * like every other workspace's does.
 *
 * The address is `?tab=grants:<applicationId>:<stage>`, a third segment under
 * the application the way `financials:spending:<pill>` sits under Spending.
 * `parseSelectionFromTab` reads the second segment and ignores the third, and
 * the sub-tab model reads the second and clamps it to a lens, so the two
 * existing readers of this param are unchanged by the extra segment.
 *
 * Sources, in order, mirroring `useWorkspaceSubTabNavModel`:
 *   1. The URL, when it names THIS application.
 *   2. `routeTabId`, when it names this application (a Phil target or a boot
 *      deep link that arrived before the shell mirrored it into the URL).
 *   3. Memory, reset to the default stage each time a different application
 *      opens, so a grant never opens on the stage the previous one was left at.
 *
 * Writes REPLACE the history entry, like every sub-tab write.
 */

/** The dashboard tab id for a stage of one application. */
export function buildGrantStageTabId(applicationId: string, stage: GrantStage): string {
  return `grants:${applicationId}:${stage}`;
}

/** The stage a `grants:<applicationId>:<stage>` id names, or null. */
export function parseStageFromTab(tab: string | null | undefined): GrantStage | null {
  if (typeof tab !== 'string') return null;
  const [root, , stage] = tab.split(':').map((s) => s.trim());
  if (root !== 'grants' || !stage) return null;
  return normalizeGrantStage(stage);
}

/** The stage `tab` names for `applicationId`, or null when it names another one. */
function stageNamedFor(tab: string | null | undefined, applicationId: string): GrantStage | null {
  return parseSelectionFromTab(tab) === applicationId ? parseStageFromTab(tab) : null;
}

export interface GrantStageAddressOptions {
  /** The open application, or null on the portfolio. */
  selectedApplicationId: string | null;
  /** The full dashboard tab id the registry passed, if any. */
  routeTabId?: string | null;
}

export function useGrantStageAddress({
  selectedApplicationId,
  routeTabId = null,
}: GrantStageAddressOptions) {
  const [searchParams, setSearchParams] = useSearchParams();
  // Same reason as the sub-tab model: the setter changes identity on every
  // URL change, and `setStage` must stay stable for the rail.
  const setSearchParamsRef = useRef(setSearchParams);
  setSearchParamsRef.current = setSearchParams;

  const urlTab = searchParams.get(DASHBOARD_TAB_PARAM);
  const [memoryStage, setMemoryStage] = useState<GrantStage>(
    () => parseStageFromTab(routeTabId) ?? DEFAULT_STAGE,
  );
  const urlStage = selectedApplicationId ? stageNamedFor(urlTab, selectedApplicationId) : null;
  const stage: GrantStage = urlStage ?? memoryStage;

  const write = useCallback((applicationId: string, next: GrantStage) => {
    setSearchParamsRef.current(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set(DASHBOARD_TAB_PARAM, buildGrantStageTabId(applicationId, next));
        return params;
      },
      { replace: true },
    );
  }, []);

  const setStage = useCallback(
    (next: GrantStage) => {
      setMemoryStage(next);
      if (selectedApplicationId) write(selectedApplicationId, next);
    },
    [selectedApplicationId, write],
  );

  // Mirror the open application and its stage into the address. A NEW open
  // (a different id than last time) resets to the address's stage or the
  // default, so memory from the previous grant never leaks into this one.
  const lastApplicationRef = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedApplicationId) {
      lastApplicationRef.current = null;
      return;
    }
    const isNewOpen = lastApplicationRef.current !== selectedApplicationId;
    lastApplicationRef.current = selectedApplicationId;
    let next = stage;
    if (isNewOpen) {
      next =
        stageNamedFor(urlTab, selectedApplicationId) ??
        stageNamedFor(routeTabId, selectedApplicationId) ??
        DEFAULT_STAGE;
      if (next !== memoryStage) setMemoryStage(next);
    }
    if (urlTab !== buildGrantStageTabId(selectedApplicationId, next)) {
      write(selectedApplicationId, next);
    }
  }, [selectedApplicationId, routeTabId, urlTab, stage, memoryStage, write]);

  return { stage, setStage };
}
