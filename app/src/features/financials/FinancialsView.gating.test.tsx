import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useNavigationType, useSearchParams } from 'react-router';
import React from 'react';
import type { WorkspaceCardPageProps } from '@features/widgets';
import type { FinanceCardData, FinanceCardDataProviderProps } from './grid/financeCardData';

const workspaceState = {
  meetsTier: false,
  isPlatformAdmin: false,
  isDemoMode: false,
  disbursementsOn: false,
  lastFlagKey: null as string | null,
  lastFlagOrg: null as string | null | undefined,
};
const providerCalls = vi.hoisted(() => ({ count: 0, lastOrgId: null as string | null }));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string, orgId?: string | null) => {
    workspaceState.lastFlagKey = key;
    workspaceState.lastFlagOrg = orgId;
    return key === 'financials.disbursements' && workspaceState.disbursementsOn;
  },
}));

vi.mock('./disbursements', () => ({
  DisbursementsCardPage: ({ nonprofit }: { nonprofit: { id?: string } }) => (
    <div data-testid="disbursements-card-page" data-org={nonprofit.id ?? ''} />
  ),
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: { id: 'np-1', name: 'Test Org' },
    user: { id: 'u-1' },
    team: [],
    events: [],
    donations: [],
    volunteers: [],
    invitations: [],
    rsvps: [],
    tickets: [],
    refresh: vi.fn(),
    isOwner: false,
  }),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    isDemoMode: workspaceState.isDemoMode,
    showPremiumModuleExplainer: false,
    isPlatformAdmin: workspaceState.isPlatformAdmin,
    userRole: 'admin',
    nonprofitId: 'np-1',
    meetsTierRequirement: () => workspaceState.meetsTier,
  }),
}));
vi.mock('@lib/financialsPhilContextBridge', () => ({ persistFinancialsPhilSubTab: vi.fn() }));

vi.mock('./grid/cards/page/runwayCard', async (importOriginal) => {
  const real = await importOriginal<typeof import('./grid/cards/page/runwayCard')>();
  return { ...real, useFinanceTools: () => ({ bankConnected: false, booksConnected: false }) };
});

vi.mock('./grid/financeCardData', () => {
  const stubData = {
    nonprofitId: 'np-1',
    nonprofit: { id: 'np-1', name: 'Test Org' },
    readiness: { state: 'ready', retry: async () => undefined },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    cash: { cashKnown: false },
    expenses: [],
    transactions: [],
    donations: [],
    funds: [],
  } as unknown as FinanceCardData;
  return {
    FinanceCardDataProvider: ({ nonprofit, children }: FinanceCardDataProviderProps) => {
      providerCalls.count += 1;
      providerCalls.lastOrgId = nonprofit.id ?? null;
      return <div data-testid="finance-card-data-provider">{children}</div>;
    },
    useFinanceCardData: () => stubData,
  };
});

vi.mock('@features/widgets', async (importOriginal) => {
  const real = await importOriginal<typeof import('@features/widgets')>();
  const WorkspaceCardPage = (props: WorkspaceCardPageProps) => (
    <div
      data-testid="finance-workspace-card-page"
      data-title={props.title ?? ''}
      data-org={props.orgKey ?? ''}
      data-open={props.openCard ?? ''}
    >
      <button type="button" onClick={() => props.onOpenCardChange('income')}>
        Open Money In
      </button>
    </div>
  );
  return {
    ...real,
    WorkspaceCardPage,
    createSavedCardLayoutStore: () => real.createLocalCardLayoutStore(),
  };
});

import FinancialManagement from './FinancialsView';
import { FINANCIALS_TAB_REQUIRED_TIER } from './utils/financialsTabGroups';

/** Read the live `?tab=` value and how the last navigation happened. */
function UrlProbe() {
  const [params] = useSearchParams();
  const navigationType = useNavigationType();
  return (
    <>
      <div data-testid="card">{params.get('card') ?? ''}</div>
      <div data-testid="navigation-type">{navigationType}</div>
    </>
  );
}

/** The view keeps its secondary in `?tab=`, so every mount sits under a router. */
function renderWs(ui: React.ReactElement, url = '/') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <UrlProbe />
      {ui}
    </MemoryRouter>,
  );
}

const UNVERIFIED_NONPROFIT = {
  id: 'np-1',
  name: 'Test Org',
  verification_status: 'unverified',
  charges_enabled: false,
  stripe_account_id: null,
};

describe('FinancialsView ungated workspace (free tier, non-demo)', () => {
  beforeEach(() => {
    workspaceState.meetsTier = false;
    workspaceState.isPlatformAdmin = false;
    workspaceState.isDemoMode = false;
    workspaceState.disbursementsOn = false;
    workspaceState.lastFlagKey = null;
    workspaceState.lastFlagOrg = null;
    providerCalls.count = 0;
    providerCalls.lastOrgId = null;
  });

  it('mounts FinanceCardPage on frame 1 without feature flags, gate strips, or GroupedTabNav', () => {
    expect(Object.keys(FINANCIALS_TAB_REQUIRED_TIER)).toHaveLength(0);
    renderWs(<FinancialManagement nonprofit={UNVERIFIED_NONPROFIT} />, '/?tab=financials:income');
    expect(providerCalls.count).toBeGreaterThan(0);
    expect(providerCalls.lastOrgId).toBe('np-1');
    expect(screen.getByTestId('finance-workspace-card-page')).toHaveAttribute(
      'data-open',
      'income',
    );
    expect(screen.queryByTestId('grouped-tab-nav')).toBeNull();
    expect(screen.queryByText('UPGRADE TO PRO')).not.toBeInTheDocument();
    expect(screen.queryByTestId('finance-verification-gate-strip')).toBeNull();
    expect(screen.queryByTestId('financials-phil-affordance')).toBeNull();
  });

  it('renders identically bare for a meets-tier context without lock badges', () => {
    workspaceState.meetsTier = true;
    renderWs(<FinancialManagement nonprofit={UNVERIFIED_NONPROFIT} />);
    expect(screen.getByTestId('finance-workspace-card-page')).toHaveAttribute('data-org', 'np-1');
    expect(screen.queryByText('UPGRADE TO PRO')).not.toBeInTheDocument();
  });

  it('holds back FinanceCardDataProvider while nonprofit id is unclaimed-user-dashboard', () => {
    renderWs(<FinancialManagement nonprofit={{ id: 'unclaimed-user-dashboard', name: 'Boot' }} />);
    expect(screen.getByLabelText('Loading Finances cards')).toBeInTheDocument();
    expect(providerCalls.count).toBe(0);
    expect(workspaceState.lastFlagOrg).toBeNull();
  });

  it('keeps FinanceCardPage primary by default when financials.disbursements is enabled and composes DisbursementsCardPage via lens toggle or ?tab=financials:disbursements', async () => {
    workspaceState.disbursementsOn = true;
    const view = renderWs(<FinancialManagement nonprofit={UNVERIFIED_NONPROFIT} />);
    expect(workspaceState.lastFlagKey).toBe('financials.disbursements');
    expect(workspaceState.lastFlagOrg).toBe('np-1');
    expect(screen.getByTestId('finance-workspace-card-page')).toHaveAttribute('data-org', 'np-1');
    expect(screen.getByTestId('financials-lens-operating')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('disbursements-card-page')).toBeNull();

    fireEvent.click(screen.getByTestId('financials-lens-disbursements'));
    expect(await screen.findByTestId('disbursements-card-page')).toHaveAttribute(
      'data-org',
      'np-1',
    );
    expect(screen.queryByTestId('finance-workspace-card-page')).toBeNull();

    fireEvent.click(screen.getByTestId('financials-lens-operating'));
    expect(screen.getByTestId('finance-workspace-card-page')).toHaveAttribute('data-org', 'np-1');
    view.unmount();

    renderWs(
      <FinancialManagement nonprofit={UNVERIFIED_NONPROFIT} />,
      '/?tab=financials:disbursements',
    );
    expect(await screen.findByTestId('disbursements-card-page')).toHaveAttribute(
      'data-org',
      'np-1',
    );
  });
});

describe('FinancialsView secondary in the URL', () => {
  beforeEach(() => {
    workspaceState.meetsTier = true;
    workspaceState.disbursementsOn = false;
    providerCalls.count = 0;
  });

  it('opens the card pop-up a ?tab=financials:<id> bookmark names', () => {
    renderWs(<FinancialManagement nonprofit={UNVERIFIED_NONPROFIT} />, '/?tab=financials:spending');
    expect(screen.getByTestId('finance-workspace-card-page')).toHaveAttribute(
      'data-open',
      'spending',
    );
  });

  it('lands a Phil route on its card pop-up and lets the next click win via REPLACE', () => {
    renderWs(
      <FinancialManagement
        nonprofit={UNVERIFIED_NONPROFIT}
        routeTabId="financials:spending:vendors"
      />,
    );
    expect(screen.getByTestId('finance-workspace-card-page')).toHaveAttribute('data-open', 'bills');
    fireEvent.click(screen.getByRole('button', { name: 'Open Money In' }));
    expect(screen.getByTestId('finance-workspace-card-page')).toHaveAttribute(
      'data-open',
      'income',
    );
    expect(screen.getByTestId('card')).toHaveTextContent('income');
    expect(screen.getByTestId('navigation-type')).toHaveTextContent('REPLACE');
  });

  it('routes a payouts deep link directly to its card pop-up', () => {
    renderWs(<FinancialManagement nonprofit={UNVERIFIED_NONPROFIT} />, '/?tab=financials:payouts');
    expect(screen.getByTestId('finance-workspace-card-page')).toHaveAttribute(
      'data-open',
      'payouts',
    );
  });
});
