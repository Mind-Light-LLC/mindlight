import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useInRouterContext, useSearchParams } from 'react-router';

import ModuleAccessPrompt from '@components/ui/ModuleAccessPrompt';
import { WORKSPACE_HEADER_COPY } from '@config/workspaceHeaderCopy';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { useOrgFeatureFlag } from '@features/feature-flags';
import { persistFinancialsPhilSubTab } from '@lib/financialsPhilContextBridge';

import type { FinancialsNonprofit } from './financials-view/types';
import FinanceCardPage from './grid/FinanceCardPage';
import { DEFAULT_FINANCIALS_TAB } from './utils/financialsTabGroups';

const DisbursementsCardPage = React.lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- keeps dark disbursements cards out of the cold financials.js chunk until financials.disbursements is enabled
  import('./disbursements').then((m) => ({ default: m.DisbursementsCardPage })),
);

export type FinancialsLens = 'operating' | 'disbursements';

interface FinancialManagementProps {
  nonprofit?: FinancialsNonprofit | null;
  setDashboardTab?: (tab: string) => void;
  routeTabId?: string | null;
}

interface FinancialManagementSurfaceProps extends FinancialManagementProps {
  searchTab?: string | null;
  searchLens?: string | null;
  onClearDisbursementsUrl?: () => void;
}

function isDisbursementsTab(tab: string | null | undefined): boolean {
  return (
    tab === 'financials:disbursements' || Boolean(tab?.startsWith('financials:disbursements:'))
  );
}

function resolveRequestedLens(
  routeTabId: string | null | undefined,
  searchTab: string | null | undefined,
  searchLens: string | null | undefined,
): FinancialsLens | null {
  if (
    searchLens === 'disbursements' ||
    isDisbursementsTab(routeTabId) ||
    isDisbursementsTab(searchTab)
  ) {
    return 'disbursements';
  }
  if (
    searchLens === 'operating' ||
    (typeof routeTabId === 'string' &&
      routeTabId.startsWith('financials:') &&
      !isDisbursementsTab(routeTabId))
  ) {
    return 'operating';
  }
  return null;
}

const LENS_BAR_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  padding: '12px 24px 0',
};

const LENS_GROUP_STYLE: React.CSSProperties = {
  display: 'inline-flex',
  padding: '4px',
  borderRadius: '999px',
  background: 'var(--ml-glass-chrome-bg, rgba(255, 255, 255, 0.86))',
  border: '1px solid var(--ml-color-border-subtle, rgba(24, 24, 27, 0.09))',
  boxShadow: 'var(--ml-shadow-soft, 0 10px 28px rgba(9, 9, 11, 0.06))',
};

function lensPillStyle(active: boolean): React.CSSProperties {
  return {
    border: 0,
    font: 'inherit',
    fontSize: '13px',
    fontWeight: 700,
    padding: '6px 14px',
    borderRadius: '999px',
    cursor: 'pointer',
    color: active ? 'var(--ml-color-text-primary, #09090b)' : 'var(--ml-color-text-muted, #52525b)',
    background: active ? 'var(--ml-color-surface-card, #ffffff)' : 'transparent',
    boxShadow: active
      ? '0 1px 3px rgba(0, 0, 0, 0.14), 0 0 0 1px var(--ml-color-border-subtle, rgba(24, 24, 27, 0.09))'
      : 'none',
  };
}

/**
 * Unified v8 Finances workspace entry point (`D-2026-12-14a`).
 *
 * `FinanceCardPage` is the unconditional default primary surface on frame 1 so operating
 * finances are never shadowed. When `financials.disbursements` is enabled for the
 * organization, a Morning-light segmented lens toggle and `financials:disbursements`
 * sub-route compose `DisbursementsCardPage` alongside `FinanceCardPage`.
 */
function FinancialManagementSurface({
  nonprofit: nonprofitProp,
  setDashboardTab,
  routeTabId,
  searchTab = null,
  searchLens = null,
  onClearDisbursementsUrl,
}: FinancialManagementSurfaceProps) {
  const { nonprofit: workspaceNonprofit } = useWorkspaceData();
  const nonprofit = (nonprofitProp ?? workspaceNonprofit ?? {}) as FinancialsNonprofit;
  const dashboardNonprofitId =
    typeof nonprofit.id === 'string' && nonprofit.id !== 'unclaimed-user-dashboard'
      ? nonprofit.id
      : null;
  const disbursementsEnabled = useOrgFeatureFlag('financials.disbursements', dashboardNonprofitId);
  const { showPremiumModuleExplainer } = useWorkspace() as {
    showPremiumModuleExplainer: boolean;
  };

  const requestedLens = resolveRequestedLens(routeTabId, searchTab, searchLens);
  const [selectedLens, setSelectedLens] = useState<FinancialsLens>(
    () => requestedLens ?? 'operating',
  );
  const routeSig = `${routeTabId ?? ''}|${searchTab ?? ''}|${searchLens ?? ''}`;
  const lastRouteSigRef = useRef(routeSig);

  useEffect(() => {
    if (lastRouteSigRef.current === routeSig) return;
    lastRouteSigRef.current = routeSig;
    if (requestedLens) {
      setSelectedLens(requestedLens);
    }
  }, [requestedLens, routeSig]);

  useEffect(() => {
    persistFinancialsPhilSubTab(DEFAULT_FINANCIALS_TAB);
  }, []);

  if (showPremiumModuleExplainer) {
    return (
      <ModuleAccessPrompt
        module={WORKSPACE_HEADER_COPY.financials.title}
        tagline={WORKSPACE_HEADER_COPY.financials.subtitle}
        source="financials_demo"
      />
    );
  }

  if (!dashboardNonprofitId) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading Finances cards">
        <span className="sr-only">Loading Finances cards</span>
      </div>
    );
  }

  const activeLens: FinancialsLens = disbursementsEnabled ? selectedLens : 'operating';

  const handleSelectOperating = () => {
    setSelectedLens('operating');
    onClearDisbursementsUrl?.();
  };

  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        minHeight: 0,
      }}
    >
      {disbursementsEnabled ? (
        <div style={LENS_BAR_STYLE}>
          <div
            role="group"
            aria-label="Finances view"
            data-testid="financials-lens-toggle"
            style={LENS_GROUP_STYLE}
          >
            <button
              type="button"
              data-testid="financials-lens-operating"
              aria-pressed={activeLens === 'operating'}
              style={lensPillStyle(activeLens === 'operating')}
              onClick={handleSelectOperating}
            >
              Operating finances
            </button>
            <button
              type="button"
              data-testid="financials-lens-disbursements"
              aria-pressed={activeLens === 'disbursements'}
              style={lensPillStyle(activeLens === 'disbursements')}
              onClick={() => setSelectedLens('disbursements')}
            >
              Aid disbursements
            </button>
          </div>
        </div>
      ) : null}

      {activeLens === 'disbursements' ? (
        <React.Suspense
          fallback={
            <div role="status" aria-busy="true" aria-label="Loading Finances cards">
              <span className="sr-only">Loading Finances cards</span>
            </div>
          }
        >
          <DisbursementsCardPage
            nonprofit={nonprofit}
            setDashboardTab={setDashboardTab}
            routeTabId={routeTabId}
          />
        </React.Suspense>
      ) : (
        <FinanceCardPage
          nonprofit={nonprofit}
          setDashboardTab={setDashboardTab}
          routeTabId={routeTabId}
        />
      )}
    </div>
  );
}

function RouterAwareFinancialManagement(props: FinancialManagementProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const clearDisbursementsUrl = useCallback(() => {
    const currentTab = searchParams.get('tab');
    const currentLens = searchParams.get('lens');
    if (!isDisbursementsTab(currentTab) && currentLens !== 'disbursements') return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (isDisbursementsTab(next.get('tab'))) {
          next.set('tab', 'financials');
        }
        if (next.get('lens') === 'disbursements') {
          next.delete('lens');
        }
        return next;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams]);

  return (
    <FinancialManagementSurface
      {...props}
      searchTab={searchParams.get('tab')}
      searchLens={searchParams.get('lens')}
      onClearDisbursementsUrl={clearDisbursementsUrl}
    />
  );
}

const FinancialManagement = (props: FinancialManagementProps) => {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <RouterAwareFinancialManagement {...props} />;
  }
  return <FinancialManagementSurface {...props} />;
};

export default FinancialManagement;
