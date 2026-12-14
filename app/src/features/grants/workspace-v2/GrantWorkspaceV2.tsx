import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router';

import { DASHBOARD_PAGE_INSET } from '@features/dashboard';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { DASHBOARD_TAB_PARAM } from '@lib/dashboardTabs';

import { grantsCardRegistry } from '../grid/cardRegistry';
import { useGrantsCardGrid } from '../grid';
import { V8GrantsCardPage } from '../grid/V8GrantsCardPage';
import { usePrefetchAllGrantMilestones } from '../hooks/useAllGrantMilestones';
import { GrantScreen } from './grant';
import { GRANT_WORKSPACE_TOKENS as T, WARM_PAPER_ROOT_PROPS } from './grantWorkspaceTokens';
import { usePortfolioData } from './hooks/usePortfolioData';
import { useGrantStageAddress } from './useGrantStageAddress';
import { parseSelectionFromTab, useGrantWorkspaceV2 } from './useGrantWorkspaceV2';

/**
 * Top-level router for the unified v8 Grants workspace.
 *
 * Mounts `V8GrantsCardPage` unconditionally once the organization id resolves, with no
 * feature-flag wait, no legacy outer `WorkspaceChromeHeader`, and no `GroupedTabNav` sub-tabs.
 * Lens and card deep links (`grants:library`, `grants:awards`, `grants:applications`,
 * `grants:discover`, `grants:approvals`, `grants:audit`) flow directly to `V8GrantsCardPage`,
 * which opens the matching card pop-up. Specific application deep links (`grants:<applicationId>`
 * and `grants:<applicationId>:<stage>`) open `GrantScreen` with addressable stages, and Back
 * returns cleanly to the Grants card grid.
 */

export interface GrantWorkspaceV2Nonprofit {
  id?: string | null;
  name?: string | null;
  [key: string]: unknown;
}

export interface GrantWorkspaceV2Props {
  nonprofit?: GrantWorkspaceV2Nonprofit;
  /** The dashboard tab id (`grants:abc` opens an application, `grants:library` a card pop-up). */
  routeTabId?: string | null;
  /** Optional rollout override retained for compatibility with external callers. */
  discoverTabEnabled?: boolean;
}

function resolveApplicationTab(tabId: string | null | undefined): string | null {
  const id = parseSelectionFromTab(tabId);
  if (!id || id === 'application') return null;
  if (typeof tabId === 'string') {
    const parts = tabId.split(':').map((part) => part.trim());
    if (parts.length === 2 && grantsCardRegistry.catalog.has(id)) return null;
  }
  return id;
}

function isNonApplicationGrantsTab(tabId: string | null | undefined): tabId is string {
  return (
    typeof tabId === 'string' &&
    (tabId === 'grants' || tabId.startsWith('grants:')) &&
    resolveApplicationTab(tabId) === null
  );
}

const ROOT_BASE_STYLE: React.CSSProperties = {
  background: T.bgApp,
  color: T.ink,
  fontFamily: T.font,
  flex: 1,
  minHeight: 0,
  height: '100%',
  overflowY: 'auto',
};

const PADDED_ROOT_STYLE: React.CSSProperties = {
  ...ROOT_BASE_STYLE,
  padding: DASHBOARD_PAGE_INSET,
  display: 'flex',
  flexDirection: 'column',
  gap: '1rem',
};

const GrantWorkspaceV2: React.FC<GrantWorkspaceV2Props> = ({
  nonprofit: nonprofitProp,
  routeTabId = null,
}) => {
  const workspaceData = useWorkspaceData();
  const nonprofit = nonprofitProp ?? workspaceData.nonprofit ?? {};
  const rawNonprofitId = typeof nonprofit?.id === 'string' ? nonprofit.id : null;
  const hasReadyNonprofit = useGrantsCardGrid(rawNonprofitId);
  const readyNonprofitId = hasReadyNonprofit ? rawNonprofitId : null;

  const [searchParams, setSearchParams] = useSearchParams();
  const setSearchParamsRef = useRef(setSearchParams);
  setSearchParamsRef.current = setSearchParams;

  const urlTab = searchParams.get(DASHBOARD_TAB_PARAM);
  const initialAddress =
    routeTabId && routeTabId !== 'grants' ? routeTabId : (urlTab ?? routeTabId);
  const initialApplicationId = resolveApplicationTab(initialAddress);

  const workspace = useGrantWorkspaceV2({
    initialTab: initialApplicationId ? `grants:${initialApplicationId}` : null,
  });
  const { openApplication, backToPortfolio: leaveApplication } = workspace;

  const returnTabRef = useRef<string>(
    isNonApplicationGrantsTab(initialAddress) ? initialAddress : 'grants',
  );
  useEffect(() => {
    if (workspace.screen !== 'portfolio') return;
    if (isNonApplicationGrantsTab(urlTab)) returnTabRef.current = urlTab;
    else if (isNonApplicationGrantsTab(routeTabId)) returnTabRef.current = routeTabId;
  }, [workspace.screen, urlTab, routeTabId]);

  const appliedRouteRef = useRef<string | null>(routeTabId);
  useEffect(() => {
    if (appliedRouteRef.current === routeTabId) return;
    appliedRouteRef.current = routeTabId;
    const nextApplicationId = resolveApplicationTab(routeTabId);
    if (nextApplicationId) {
      openApplication(nextApplicationId);
    } else if (routeTabId) {
      leaveApplication();
    }
  }, [routeTabId, openApplication, leaveApplication]);

  const stageAddress = useGrantStageAddress({
    selectedApplicationId: workspace.selectedApplicationId,
    routeTabId: initialAddress,
  });

  const backToPortfolio = useCallback(() => {
    leaveApplication();
    const targetTab = returnTabRef.current;
    setSearchParamsRef.current(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set(DASHBOARD_TAB_PARAM, targetTab);
        return next;
      },
      { replace: true },
    );
  }, [leaveApplication]);

  const isGrantScreen = workspace.screen === 'grant' && Boolean(workspace.selectedApplicationId);
  const data = usePortfolioData(isGrantScreen ? readyNonprofitId : null);
  usePrefetchAllGrantMilestones(isGrantScreen ? readyNonprofitId : null);
  const selectedApplication = useMemo(() => {
    if (!workspace.selectedApplicationId) return null;
    return (
      data.applications.find((application) => application.id === workspace.selectedApplicationId) ??
      null
    );
  }, [data.applications, workspace.selectedApplicationId]);

  if (isGrantScreen && workspace.selectedApplicationId) {
    return (
      <div
        {...WARM_PAPER_ROOT_PROPS}
        style={{
          background: T.bgApp,
          color: T.ink,
          fontFamily: T.font,
          minHeight: 'calc(100vh - 56px)',
        }}
      >
        {!readyNonprofitId || (data.loading && !selectedApplication) ? (
          <div
            role="status"
            aria-busy="true"
            aria-label="Opening this application"
            data-testid="grant-open-skeleton"
            style={{ padding: 24 }}
          >
            <span className="sr-only">Opening this application</span>
          </div>
        ) : (
          <GrantScreen
            application={selectedApplication}
            applicationId={workspace.selectedApplicationId}
            onBack={backToPortfolio}
            nonprofitId={readyNonprofitId}
            roster={data.roster}
            stage={stageAddress.stage}
            onStageChange={stageAddress.setStage}
          />
        )}
      </div>
    );
  }

  if (!readyNonprofitId) {
    return (
      <div {...WARM_PAPER_ROOT_PROPS} style={PADDED_ROOT_STYLE}>
        <div role="status" aria-busy="true" aria-label="Loading Grants cards">
          <span className="sr-only">Loading Grants cards</span>
        </div>
      </div>
    );
  }

  const cardRouteTabId = resolveApplicationTab(routeTabId) ? 'grants' : routeTabId;
  return (
    <div {...WARM_PAPER_ROOT_PROPS} style={ROOT_BASE_STYLE}>
      <V8GrantsCardPage nonprofitId={readyNonprofitId} routeTabId={cardRouteTabId} />
    </div>
  );
};

export default GrantWorkspaceV2;
