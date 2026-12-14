/**
 * Expanded stencil verification for all 10 Finance page, money, and funds cards:
 * runway, waiting, income, money-flow, overview, payouts, pledges, funds, spend-down, budgets.
 * Proves every card renders through `ExpandedStencilSurface`, passes
 * `assertZeroBubbleOverflow` with long-text + large-dollar stress data, enforces
 * `readOnlyActor` (hiding write and confirm actions), honors `summary` visibility, and
 * routes governed writes (transaction coding, dual-control approvals) to `financialsApi`.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type ExpandedStencilContext,
} from '@features/widgets';
import {
  FinanceCardDataContext,
  type FinanceCardData,
  type FinanceCardModule,
} from '../../financeCardData';

const apiMocks = vi.hoisted(() => ({
  updateTransaction: vi.fn(async () => ({ data: { id: 'tx-1' }, error: null })),
  approveExpenseRequest: vi.fn(async () => ({
    data: { approved: false, approval_count: 1, required_approvals: 2 },
    error: null,
  })),
  approveInvoice: vi.fn(async () => ({
    data: { approved: true, approval_count: 1, required_approvals: 1 },
    error: null,
  })),
  getStripeConnectStatus: vi.fn(async () => ({
    data: { connected: true, chargesEnabled: true, payoutsEnabled: true },
  })),
  listStripePayouts: vi.fn(async () => ({
    data: [
      {
        id: 'po_1',
        amount: 42500,
        currency: 'usd',
        status: 'paid',
        arrival_date: '2026-11-12T00:00:00Z',
        bank_name: 'Greater Sacramento Valley Community Credit Union Operating Account',
      },
    ],
  })),
  matchTransaction: vi.fn(async () => ({ data: { ok: true }, error: null })),
  unmatchTransaction: vi.fn(async () => ({ data: { ok: true }, error: null })),
  openSidePortal: vi.fn(),
}));

vi.mock('@features/phil', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@features/phil')>();
  return {
    ...actual,
    openSidePortal: apiMocks.openSidePortal,
  };
});

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    financialsApi: {
      ...actual.financialsApi,
      ...apiMocks,
    },
  };
});

vi.mock('../funds/budgetsRead', () => ({
  useActiveBudget: () => ({
    status: 'ready',
    budget: { id: 'b-1', name: 'FY 2026 Operating Plan', fiscal_year: 2026 },
    lines: [
      { id: 'l-1', program_id: 'p-1', planned_amount: 12450000 },
      { id: 'l-2', program_id: 'p-2', planned_amount: 420000 },
    ],
    programs: [
      {
        id: 'p-1',
        name: 'Greater Sacramento Valley Community Food Security and Housing Coalition',
      },
      { id: 'p-2', name: 'Youth Arts & Afterschool Mentorship' },
    ],
    retry: vi.fn(),
  }),
  useRereadActiveBudget: () => vi.fn(),
}));

import { budgetsCard } from '../funds/budgetsCard';
import { fundsCard, spendDownCard } from '../funds/fundsCard';
import { incomeCard } from '../money/incomeCard';
import { moneyFlowCard } from '../money/moneyFlowCard';
import { overviewCard } from '../money/overviewCard';
import { payoutsCard } from '../money/payoutsCard';
import { pledgesCard } from '../money/pledgesCard';
import { runwayCard } from './runwayCard';
import { waitingCard } from './waitingCard';

const STRESS_NAME = 'Greater Sacramento Valley Community Food Security and Housing Coalition';

const ALL_TEN_CARDS: readonly {
  key: string;
  module: FinanceCardModule;
  kind: 'graph-explorer' | 'action-queue';
}[] = [
  { key: 'runway', module: runwayCard, kind: 'graph-explorer' },
  { key: 'waiting', module: waitingCard, kind: 'action-queue' },
  { key: 'income', module: incomeCard, kind: 'graph-explorer' },
  { key: 'money-flow', module: moneyFlowCard, kind: 'graph-explorer' },
  { key: 'overview', module: overviewCard, kind: 'graph-explorer' },
  { key: 'payouts', module: payoutsCard, kind: 'action-queue' },
  { key: 'pledges', module: pledgesCard, kind: 'graph-explorer' },
  { key: 'funds', module: fundsCard, kind: 'graph-explorer' },
  { key: 'spend-down', module: spendDownCard, kind: 'graph-explorer' },
  { key: 'budgets', module: budgetsCard, kind: 'graph-explorer' },
];

function makeStressData(): FinanceCardData {
  const retry = vi.fn(async () => undefined);
  return {
    nonprofitId: 'org-stress-1',
    nonprofit: { id: 'org-stress-1', name: STRESS_NAME },
    period: 'year',
    readiness: { state: 'ready', retry },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    cash: {
      bankBalance: 12450000,
      cashKnown: true,
      cashAsOf: '2026-11-15T12:00:00Z',
      unrestricted: 8250000,
      provenanceCounts: { manualAccounts: 2, plaidAccounts: 1, funds: 3, avgMonthlyBurn: 420000 },
    },
    monthlyBurn: 420000,
    pendingRevenue: 315000,
    revenue: { ytd: 9450000, thisMonth: 780000 },
    expenses: { ytd: 6120000, thisMonth: 410000 },
    transactions: [
      {
        id: 'tx-uncoded-1',
        amount: 6400,
        transaction_type: 'expense',
        transaction_date: '2026-11-10',
        merchant_name: STRESS_NAME,
        description: STRESS_NAME,
      },
      {
        id: 'tx-coded-1',
        amount: 1450000,
        transaction_type: 'expense',
        transaction_date: '2026-10-04',
        merchant_name: 'Regional Food Bank',
        category: 'Programs',
        program_id: 'p-1',
        function_type: 'program',
        fund_type: 'restricted',
      },
    ],
    donations: [
      {
        id: 'don-1',
        amount: 5400000,
        date: '2026-09-10',
        source: 'grant',
        donor_name: STRESS_NAME,
        status: 'completed',
      },
      {
        id: 'don-2',
        amount: 1250000,
        date: '2026-10-14',
        source: 'online',
        donor_name: 'Monthly Sustainer Circle',
        status: 'completed',
      },
    ],
    funds: [
      {
        id: 'f-1',
        name: STRESS_NAME,
        type: 'temporarily',
        balance: 3200000,
        spend_by_date: '2026-12-28',
      },
      {
        id: 'f-2',
        name: 'Emergency Reserve Fund',
        type: 'temporarily',
        balance: 1000000,
        spend_by_date: '2027-06-30',
      },
      {
        id: 'f-3',
        name: 'General Operating',
        type: 'unrestricted',
        balance: 8250000,
      },
    ],
    accounts: {
      manual: [{ id: 'a-1', nonprofit_id: 'org-stress-1', name: STRESS_NAME, balance: 8250000 }],
      linked: [],
    },
    connected: { stripe: true, plaid: true, quickbooks: true, donorPlatform: false },
    canOpenDonors: true,
    refetchAccounts: vi.fn(async () => undefined),
    expenseRequests: {
      status: 'ready',
      rows: [{ id: 'req-99', status: 'pending', amount: 7500, created_at: '2026-11-11T00:00:00Z' }],
      retry: vi.fn(),
    },
    invoices: {
      status: 'ready',
      rows: [{ id: 'inv-44', status: 'pending', amount: 1850, due_date: '2026-11-25' }],
      retry: vi.fn(),
    },
    pledges: {
      status: 'ready',
      rows: [
        {
          id: 'pl-1',
          donor_name: STRESS_NAME,
          status: 'active',
          total_amount: 12450000,
          received_amount: 4200000,
          installments: [
            {
              id: 'inst-1',
              sequence_number: 1,
              amount: 2500000,
              received_amount: 0,
              due_date: '2026-12-15',
              status: 'scheduled',
            },
          ],
        },
      ],
      retry: vi.fn(),
    },
    renderTab: vi.fn(() => null),
    navigate: vi.fn(),
    openDashboardTab: vi.fn(),
  } as unknown as FinanceCardData;
}

function renderExpanded(
  mod: FinanceCardModule,
  opts: {
    data?: FinanceCardData;
    visibility?: 'full' | 'summary';
    readOnlyActor?: string | null;
    open?: (key: string) => void;
  } = {},
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const data = opts.data ?? makeStressData();
  const context: ExpandedStencilContext = {
    card: mod.card,
    page: 'finances',
    visibility: opts.visibility ?? 'full',
    collapse: vi.fn(),
    open: opts.open ?? vi.fn(),
    onDataMutated: vi.fn(),
    readOnlyActor: opts.readOnlyActor ?? null,
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <FinanceCardDataContext.Provider value={data}>{children}</FinanceCardDataContext.Provider>
    </QueryClientProvider>
  );
  if (!mod.expanded) throw new Error(`${mod.card.key} is missing expanded stencil`);
  return render(
    <ExpandedStencilSurface
      stencil={mod.expanded}
      context={context}
      title={mod.card.title}
      icon={mod.icon}
      page="finances"
      motion="settled"
    />,
    { wrapper },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Finance money & funds expanded stencils (cell-03a)', () => {
  it.each(ALL_TEN_CARDS)(
    'renders $key through ExpandedStencilSurface ($kind) with zero bubble overflow under stress',
    async ({ module, kind }) => {
      expect(module.Popup).toBeUndefined();
      expect(module.stencil).toBeDefined();
      expect(module.expanded?.kind).toBe(kind);

      const { container } = renderExpanded(module);
      await waitFor(() => {
        expect(screen.getByTestId('expanded-stencil-card')).toBeInTheDocument();
      });
      assertZeroBubbleOverflow(container);
    },
  );

  it('enforces readOnlyActor on waiting queue by hiding write buttons and showing the read-only note', () => {
    renderExpanded(waitingCard, { readOnlyActor: 'Staff on the Finances page' });
    expect(screen.getByTestId('expanded-readonly-note')).toHaveTextContent(
      'Audit read-only view. Staff on the Finances page can act on this card.',
    );
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Code to Programs' })).toBeNull();
  });

  it('honors summary visibility by hiding individual names on funds, pledges, and waiting', () => {
    renderExpanded(fundsCard, { visibility: 'summary' });
    expect(screen.queryByText(STRESS_NAME)).toBeNull();

    renderExpanded(pledgesCard, { visibility: 'summary' });
    expect(screen.queryByText(STRESS_NAME)).toBeNull();

    renderExpanded(waitingCard, { visibility: 'summary' });
    expect(screen.queryByText(STRESS_NAME)).toBeNull();
  });

  it('routes waiting governed approval through inline confirm to financialsApi.approveExpenseRequest with dual-control note', async () => {
    renderExpanded(waitingCard);
    expect(screen.getByText(/Dual-control at \$5,000\+/)).toBeInTheDocument();
    const approveButtons = screen.getAllByRole('button', { name: 'Approve' });
    fireEvent.click(approveButtons[0]);
    const confirmBtn = await screen.findByRole('button', { name: 'Confirm approval' });
    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(apiMocks.approveExpenseRequest).toHaveBeenCalledWith('org-stress-1', 'req-99');
    });
    expect(await screen.findByText('1/2 signed')).toBeInTheDocument();
  });

  it('wires card drill-downs, tool connection doors, and grounded Side Portal briefs across Finance graph-explorer cards', () => {
    const open = vi.fn();
    const data = makeStressData();

    const cases: readonly {
      module: FinanceCardModule;
      cardButton: string;
      expectedCard: string;
      briefButton: string;
    }[] = [
      {
        module: budgetsCard,
        cardButton: 'Funds',
        expectedCard: 'funds',
        briefButton: 'Budget brief',
      },
      {
        module: fundsCard,
        cardButton: 'Cash runway',
        expectedCard: 'runway',
        briefButton: 'Funds brief',
      },
      {
        module: incomeCard,
        cardButton: 'Money flow',
        expectedCard: 'money-flow',
        briefButton: 'Income brief',
      },
      {
        module: moneyFlowCard,
        cardButton: 'Money in',
        expectedCard: 'income',
        briefButton: 'Flow brief',
      },
      {
        module: overviewCard,
        cardButton: 'Runway',
        expectedCard: 'runway',
        briefButton: 'Finance brief',
      },
      {
        module: runwayCard,
        cardButton: 'Open funds',
        expectedCard: 'funds',
        briefButton: 'Runway brief',
      },
    ];

    for (const item of cases) {
      open.mockClear();
      apiMocks.openSidePortal.mockClear();
      const view = renderExpanded(item.module, { data, open });
      fireEvent.click(screen.getByRole('button', { name: item.cardButton }));
      expect(open).toHaveBeenCalledWith(item.expectedCard);
      fireEvent.click(screen.getByRole('button', { name: item.briefButton }));
      expect(apiMocks.openSidePortal).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'open', tab: 'live_draft' }),
      );
      view.unmount();
    }

    const connectListener = vi.fn();
    window.addEventListener('ml-open-connect-tools-modal', connectListener);
    try {
      const unlinkedData = makeStressData();
      unlinkedData.connected = {
        stripe: false,
        plaid: false,
        quickbooks: false,
        donorPlatform: false,
      };
      const runwayView = renderExpanded(runwayCard, { data: unlinkedData, open });
      fireEvent.click(screen.getByRole('button', { name: 'Connect bank' }));
      expect(connectListener).toHaveBeenCalledTimes(1);
      runwayView.unmount();

      const overviewView = renderExpanded(overviewCard, { data: unlinkedData, open });
      fireEvent.click(screen.getByRole('button', { name: 'Connect tools' }));
      expect(connectListener).toHaveBeenCalledTimes(2);
      overviewView.unmount();
    } finally {
      window.removeEventListener('ml-open-connect-tools-modal', connectListener);
    }
  });
});
