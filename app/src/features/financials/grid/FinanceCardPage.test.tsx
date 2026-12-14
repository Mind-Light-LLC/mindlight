import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { OPEN_SIDE_PORTAL_EVENT, type OpenSidePortalDetail } from '@features/phil';
import type { FinanceCardData, FinanceCardDataProviderProps } from './financeCardData';

const workspace = vi.hoisted(() => ({ userRole: 'owner' as string | null }));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ userRole: workspace.userRole }),
}));

/** The real grid on this device's storage, so no table is read. */
vi.mock('@features/widgets', async (importOriginal) => {
  const widgets = await importOriginal<typeof import('@features/widgets')>();
  return { ...widgets, createSavedCardLayoutStore: () => widgets.createLocalCardLayoutStore() };
});

const provider = vi.hoisted(() => ({
  props: null as FinanceCardDataProviderProps | null,
  data: null as FinanceCardData | null,
  overrides: {} as Partial<FinanceCardData>,
}));
/** The page's data stands in: two transactions to code, money for six months. */
vi.mock('./financeCardData', async (importOriginal) => {
  const real = await importOriginal<typeof import('./financeCardData')>();
  // A card's own cached read stays paused offline here, so no card reaches the network.
  const { QueryClient, QueryClientProvider, onlineManager } = await import('@tanstack/react-query');
  onlineManager.setOnline(false);
  const queries = new QueryClient();
  const uncoded = { amount: 40, transaction_type: 'expense', transaction_date: '2026-11-02' };
  const data = {
    nonprofitId: 'org-1',
    nonprofit: { id: 'org-1' },
    readiness: { state: 'ready', retry: async () => undefined },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    cash: {
      bankBalance: 120000,
      cashKnown: true,
      cashIssue: null,
      cashAsOf: '2026-11-08',
      unrestricted: 90000,
      provenanceCounts: { avgMonthlyBurn: 15000 },
    },
    monthlyBurn: 9000,
    expenses: [],
    transactions: [uncoded, { ...uncoded, amount: 60 }],
    donations: [],
    funds: [],
    accounts: { manual: [], linked: [] },
    connected: { stripe: false, plaid: true, quickbooks: true, donorPlatform: false },
    canOpenDonors: false,
    refetchAccounts: async () => undefined,
    invoices: { status: 'ready', rows: [], retry: () => undefined },
    expenseRequests: { status: 'idle', rows: [], retry: () => undefined },
    payrollAllocations: { status: 'idle', rows: [], retry: () => undefined },
    renderTab: (tab: string) => <p>body for {tab}</p>,
  } as unknown as FinanceCardData;
  return {
    ...real,
    FinanceCardDataProvider: (props: FinanceCardDataProviderProps) => {
      provider.props = props;
      provider.data = {
        ...data,
        ...provider.overrides,
        navigate: props.onNavigate ?? (() => undefined),
        openDashboardTab: props.setDashboardTab ?? null,
      };
      return (
        <real.FinanceCardDataContext.Provider value={provider.data}>
          <QueryClientProvider client={queries}>{props.children}</QueryClientProvider>
        </real.FinanceCardDataContext.Provider>
      );
    },
  };
});

import FinanceCardPage from './FinanceCardPage';
import type { FinanceCardPageProps } from './FinanceCardPage';
import { FINANCE_SEED_KEYS, borrowFinanceCards, financeReads } from './financeCards';

function Url() {
  const location = useLocation();
  return <output data-testid="url">{location.search}</output>;
}

async function renderPage(props: Partial<FinanceCardPageProps> = {}, url = '/') {
  const view = render(
    <MemoryRouter initialEntries={[url]}>
      <Url />
      <FinanceCardPage nonprofit={{ id: 'org-1' }} {...props} />
    </MemoryRouter>,
  );
  // The lazy grid, then the store's answer.
  await waitFor(() => expect(screen.queryByRole('status', { name: /Finances cards/ })).toBeNull());
  await act(() => Promise.resolve());
  return view;
}

const titles = () =>
  screen.getAllByRole('article').map((card) => card.querySelector('h2')?.textContent);
const url = () => screen.getByTestId('url').textContent;
const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

beforeEach(() => {
  workspace.userRole = 'owner';
  provider.props = null;
  provider.overrides = {};
  resetOverlayRuntime();
  window.localStorage.clear();
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 1000);
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('PointerEvent', MouseEvent);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('FinanceCardPage', () => {
  it('draws the unified v8 header, segmented period toggle, and Phil brief above the cards', async () => {
    await renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Finances' })).toBeInTheDocument();
    expect(screen.getByText('Budgets, transactions, and financial health.')).toBeInTheDocument();
    expect(screen.getByText('Books synced')).toBeInTheDocument();

    const periodGroup = screen.getByRole('group', { name: 'Time period' });
    const monthBtn = within(periodGroup).getByRole('button', { name: 'This month' });
    const quarterBtn = within(periodGroup).getByRole('button', { name: 'This quarter' });
    const yearBtn = within(periodGroup).getByRole('button', { name: 'This year' });
    expect(yearBtn).toHaveAttribute('aria-pressed', 'true');
    expect(monthBtn).toHaveAttribute('aria-pressed', 'false');
    expect(quarterBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(monthBtn);
    expect(monthBtn).toHaveAttribute('aria-pressed', 'true');
    expect(yearBtn).toHaveAttribute('aria-pressed', 'false');

    expect(screen.getByTestId('finance-phil-sentence')).toHaveTextContent(
      'You can run for about six months on money that is free to spend. 2 things are waiting on you.',
    );
    const seeded = borrowFinanceCards(FINANCE_SEED_KEYS).map((module) => module.card.title);
    expect(titles()).toEqual(seeded);
    const reads = financeReads(FINANCE_SEED_KEYS);
    expect(provider.props).toMatchObject({ nonprofit: { id: 'org-1' }, reads });
  });

  it('shows waiting-for-tools freshness, brief, and not-connected card frames when bank and books are unlinked', async () => {
    provider.overrides = {
      cash: {
        bankBalance: 0,
        cashKnown: false,
        cashIssue: null,
        cashAsOf: null,
        unrestricted: 0,
        provenanceCounts: { avgMonthlyBurn: 0 },
      } as unknown as FinanceCardData['cash'],
      monthlyBurn: 0,
      transactions: [],
      donations: [],
      funds: [],
      connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
    };
    await renderPage();
    expect(screen.getByText('Waiting for your bank and books')).toBeInTheDocument();
    expect(screen.getByTestId('finance-phil-sentence')).toHaveTextContent(
      'Connect your bank and books, and Phil fills this page in.',
    );
    expect(screen.getAllByText('Not connected').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/your bank and books/i).length).toBeGreaterThan(0);
    // Single Connect your bank and books CTA lives in the top-left header, never repeated inside cards.
    expect(screen.getAllByRole('button', { name: 'Connect your bank and books' })).toHaveLength(1);
    expect(screen.getByTestId('workspace-top-left-action')).toContainElement(
      screen.getByTestId('finance-connect-bank-books-btn'),
    );
  });

  it('opens the card the address names and keeps the open card in the address', async () => {
    await renderPage({}, '/?card=waiting');
    expect(screen.getByTestId('expanded-stencil-card')).toHaveAccessibleName(
      'Waiting on you, expanded',
    );
    escape();
    await act(() => Promise.resolve());
    expect(url()).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Open Cash on hand' }));
    expect(url()).toBe('?card=runway');
    expect(screen.getByTestId('expanded-stencil-card')).toHaveAccessibleName(
      'Cash on hand, expanded',
    );
  });

  it("opens an old address's card once it is registered, else the page itself", async () => {
    await renderPage({ routeTabId: 'financials:funds' }, '/?tab=financials:spending');
    const funds = borrowFinanceCards(['funds']).length > 0;
    expect(screen.queryAllByTestId('expanded-stencil-card')).toHaveLength(funds ? 1 : 0);
    if (funds) {
      expect(screen.getByTestId('expanded-stencil-card')).toHaveAccessibleName(
        'Funds and restrictions, expanded',
      );
    }
    const [tab, card] = ['tab', 'card'].map((key) => new URLSearchParams(url() ?? '').get(key));
    expect([tab, card]).toEqual(['financials:spending', funds ? 'funds' : null]);
  });

  it('routes a card header door to that target card in place', async () => {
    await renderPage({}, '/?card=waiting');
    const spending = borrowFinanceCards(['spending']).length > 0;
    fireEvent.click(
      within(screen.getByTestId('expanded-stencil-card')).getByRole('button', {
        name: 'Spending inbox',
      }),
    );
    expect(url()).toBe(spending ? '?card=spending' : '');
    await waitFor(() =>
      expect(screen.queryAllByTestId('expanded-stencil-card')).toHaveLength(spending ? 1 : 0),
    );
  });

  it('shows a person with no role on the team nothing, as the tier model fails closed', async () => {
    workspace.userRole = 'none';
    await renderPage({}, '/?card=runway');
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    expect(screen.queryByTestId('expanded-stencil-card')).toBeNull();
  });

  it('renders runway expanded surface in place without legacy modal chrome', async () => {
    await renderPage({}, '/?card=runway');
    const surface = screen.getByTestId('expanded-stencil-card');
    expect(surface).toHaveAccessibleName('Cash on hand, expanded');
    expect(within(surface).getByTestId('expanded-graph-explorer')).toBeInTheDocument();
  });

  it('never pins ReportedFinancialSnapshotCard above the Finances header and treats recurring/grant/budget orgs as linked', async () => {
    provider.overrides = {
      cash: {
        bankBalance: 0,
        cashKnown: false,
        cashIssue: null,
        cashAsOf: null,
        unrestricted: 0,
        provenanceCounts: { avgMonthlyBurn: 0 },
      } as unknown as FinanceCardData['cash'],
      monthlyBurn: 0,
      transactions: [],
      donations: [],
      funds: [{ id: 'f1', name: 'Youth grant', type: 'temporarily', balance: 50000 }],
      recurringExpenses: {
        status: 'ready',
        rows: [{ id: 'r1', name: 'Rent', amount: 250000, frequency: 'monthly', status: 'active' }],
        retry: () => undefined,
      },
      reportedSnapshots: [
        {
          assertionId: 'snap-1',
          fieldKey: 'financial_statement_fy2025',
          fiscalYear: 2025,
          asOfDate: '2025-12-31',
          asOfLabel: 'Dec 31, 2025',
          sourceKind: 'audited_financials',
          sourceKindLabel: 'Audited Financials',
          headerBadge: 'As of Dec 31, 2025 · Audited Financials',
          auditorOrPreparer: null,
          totalRevenue: 600000,
          totalExpenses: 500000,
          programExpenses: 400000,
          managementGeneralExpenses: 60000,
          fundraisingExpenses: 40000,
          cashAndEquivalents: 50000,
          contractsReceivableNet: null,
          totalAssets: 80000,
          totalLiabilities: 10000,
          netAssetsWithoutRestrictions: 20000,
          netAssetsWithRestrictions: 50000,
          totalNetAssets: 70000,
          functionalSplit: null,
          evidenceQuote: null,
          sourceLocation: null,
          workspaceFileId: null,
          recordedAt: '2026-01-15T00:00:00Z',
        },
      ],
      connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
    };
    await renderPage();
    expect(screen.getByText('Books synced')).toBeInTheDocument();
    expect(screen.queryByText('As of Dec 31, 2025 · Audited Financials')).toBeNull();
    expect(screen.getByTestId('finance-phil-sentence').textContent).not.toContain(
      '$0 free to spend',
    );
  });
});
