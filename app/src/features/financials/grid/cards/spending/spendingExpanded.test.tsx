import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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
import { allocationBasesCard } from './allocationBasesCard';
import { billsCard } from './billsCard';
import { payrollCard } from './payrollCard';
import { recurringExpensesCard } from './recurringExpensesCard';
import { requestsCard } from './requestsCard';
import { spendingCard } from './spendingCard';

const apiMocks = vi.hoisted(() => ({
  updateTransaction: vi.fn(),
  approveInvoice: vi.fn(),
  markInvoicePaid: vi.fn(),
  approveExpenseRequest: vi.fn(),
  updateExpenseRequest: vi.fn(),
  getPolicy: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    financialsApi: {
      ...actual.financialsApi,
      updateTransaction: apiMocks.updateTransaction,
      approveInvoice: apiMocks.approveInvoice,
      markInvoicePaid: apiMocks.markInvoicePaid,
      approveExpenseRequest: apiMocks.approveExpenseRequest,
      updateExpenseRequest: apiMocks.updateExpenseRequest,
    },
    costAllocationBasesApi: {
      ...actual.costAllocationBasesApi,
      listCostAllocationBases: vi.fn(),
    },
  };
});

vi.mock('@api/domains/approvals', () => ({
  financeApprovalApi: { getPolicy: apiMocks.getPolicy },
  statusAfterDecision: (state: { approved: boolean }, pending: string) =>
    state.approved ? 'approved' : pending,
}));

const STRESS_NAME =
  'Community Neighborhood Multi-Service Revitalization Coalition and Emergency Food Pantry Network Logistics LLC';

function makeData(stress = false): FinanceCardData {
  const vendor = stress ? STRESS_NAME : 'Sunrise Pantry Supply';
  const staff = stress ? STRESS_NAME : 'Jordan Rivera';
  return {
    nonprofitId: 'org-1',
    nonprofit: { id: 'org-1', name: 'Harbor Hope Nonprofit' },
    period: 'month',
    readiness: { state: 'ready', retry: vi.fn() },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    cash: { bankBalance: 120_000, cashKnown: true } as FinanceCardData['cash'],
    monthlyBurn: 14_000,
    pendingRevenue: 0,
    revenue: null as unknown as FinanceCardData['revenue'],
    expenses: null,
    transactions: [
      {
        id: 'tx-1',
        amount: -640,
        transaction_type: 'expense',
        vendor_name: vendor,
        description: stress ? `${STRESS_NAME} quarterly distribution` : 'Pantry bags',
        transaction_date: '2026-11-10',
        category: null,
        program_id: null,
        program_area: null,
      },
    ] as FinanceCardData['transactions'],
    donations: [],
    funds: [],
    fundTotals: { unrestricted: 0, temporarily: 0, permanently: 0, total: 0 },
    accounts: { manual: [], linked: [] },
    compositionRollup: null as unknown as FinanceCardData['compositionRollup'],
    connected: { stripe: true, plaid: true, quickbooks: true, donorPlatform: false },
    canOpenDonors: true,
    refetchAccounts: vi.fn(),
    incomeChannels: {
      channels: [],
      readFailed: false,
    } as unknown as FinanceCardData['incomeChannels'],
    fundWorkplace: { classRows: [] } as unknown as FinanceCardData['fundWorkplace'],
    programBudgets: {
      rows: [],
      loading: false,
      error: false,
    } as unknown as FinanceCardData['programBudgets'],
    statements: 'no-data',
    invoices: {
      status: 'ready',
      retry: vi.fn(),
      rows: [
        {
          id: 'inv-1',
          vendor_id: 'v1',
          vendors: { name: vendor, category: 'services' },
          invoice_number: 'INV-2026-9001',
          description: 'Monthly pantry delivery',
          amount: 650_000, // $6,500 -> triggers dual-control (>= $5,000)
          currency: 'USD',
          due_date: '2026-11-20',
          status: 'pending',
        },
      ],
    },
    expenseRequests: {
      status: 'ready',
      retry: vi.fn(),
      rows: [
        {
          id: 'req-1',
          status: 'submitted',
          amount: 550_000, // $5,500 -> triggers dual-control (>= $5,000)
          description: vendor,
          category: 'Program supplies',
          created_at: '2026-11-08T12:00:00Z',
        } as FinanceCardData['expenseRequests']['rows'][number],
      ],
    },
    payrollAllocations: {
      status: 'ready',
      retry: vi.fn(),
      rows: [
        {
          id: 'p1',
          period_start: '2026-10-16',
          period_end: '2026-10-31',
          employee_ref: `${staff} (Program Director)`,
          function_type: 'program',
          program_id: 'prog-1',
          allocation_pct: 75,
          gross_amount: 15_000,
        },
        {
          id: 'p2',
          period_start: '2026-10-16',
          period_end: '2026-10-31',
          employee_ref: `${staff} (Program Director)`,
          function_type: 'management',
          program_id: null,
          allocation_pct: 25,
          gross_amount: 5_000,
        },
      ],
    },
    reportArtifacts: { status: 'idle', rows: [], retry: vi.fn() },
    pledges: { status: 'idle', rows: [], retry: vi.fn() },
    recurringExpenses: {
      status: 'ready',
      retry: vi.fn(),
      rows: [
        {
          id: 'rec-1',
          name: vendor,
          amount: 480_000,
          frequency: 'monthly',
          status: 'active',
        },
      ],
    },
    costAllocationBases: {
      status: 'ready',
      retry: vi.fn(),
      rows: [
        {
          id: 'basis-1',
          name: vendor,
          basis_type: 'square_footage',
          program_pct: 78,
          management_pct: 14,
          fundraising_pct: 8,
          effective_from: '2026-01-01',
          note: stress ? STRESS_NAME : 'Annual facility measurement',
        },
      ],
    },
    renderTab: () => null,
    navigate: vi.fn(),
    openDashboardTab: vi.fn(),
  };
}

function renderExpanded(
  module: FinanceCardModule,
  opts: { stress?: boolean; visibility?: 'full' | 'summary'; readOnlyActor?: string | null } = {},
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const data = makeData(opts.stress ?? false);
  const context: ExpandedStencilContext = {
    card: module.card,
    page: 'finances',
    visibility: opts.visibility ?? 'full',
    orgKey: 'org-1',
    collapse: vi.fn(),
    open: vi.fn(),
    onDataMutated: vi.fn(),
    readOnlyActor: opts.readOnlyActor ?? null,
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <FinanceCardDataContext.Provider value={data}>{children}</FinanceCardDataContext.Provider>
    </QueryClientProvider>
  );
  if (!module.expanded) throw new Error(`Missing expanded stencil on ${module.card.key}`);
  return {
    data,
    context,
    ...render(
      <ExpandedStencilSurface
        stencil={module.expanded}
        context={context}
        title={module.card.title}
        icon={module.icon}
        page="finances"
        motion="settled"
      />,
      { wrapper },
    ),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  apiMocks.getPolicy.mockResolvedValue({
    data: { threshold_minor_units: 500_000, required_approvals: 2 },
    error: null,
  });
  apiMocks.updateTransaction.mockResolvedValue({ data: { id: 'tx-1' }, error: null });
  apiMocks.approveInvoice.mockResolvedValue({
    data: { approved: false, approval_count: 1, required_approvals: 2 },
    error: null,
  });
  apiMocks.approveExpenseRequest.mockResolvedValue({
    data: { approved: false, approval_count: 1, required_approvals: 2 },
    error: null,
  });
});

const SPENDING_MODULES: readonly FinanceCardModule[] = [
  spendingCard,
  billsCard,
  payrollCard,
  recurringExpensesCard,
  allocationBasesCard,
  requestsCard,
];

describe('spending expanded stencils', () => {
  it.each(SPENDING_MODULES.map((m) => [m.card.key, m] as const))(
    '%s renders through ExpandedStencilSurface with zero bubble overflow (normal and stress)',
    (_key, module) => {
      const normal = renderExpanded(module, { stress: false });
      assertZeroBubbleOverflow(normal.container);
      normal.unmount();

      const stress = renderExpanded(module, { stress: true });
      assertZeroBubbleOverflow(stress.container);
      stress.unmount();
    },
  );

  it('enforces dual-control >= $5,000 approval confirmation and calls financialsApi.approveInvoice on bills', async () => {
    renderExpanded(billsCard);
    expect(screen.getByText(/2 approvers >= \$5K/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(screen.getByText(/Requires 2 approvers/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve bill' }));
    await waitFor(() => expect(apiMocks.approveInvoice).toHaveBeenCalledWith('org-1', 'inv-1'));
  });

  it('enforces dual-control >= $5,000 approval confirmation and calls financialsApi.approveExpenseRequest on requests', async () => {
    renderExpanded(requestsCard);
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(screen.getByText(/Requires 2 approvers/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve request' }));
    await waitFor(() =>
      expect(apiMocks.approveExpenseRequest).toHaveBeenCalledWith('org-1', 'req-1'),
    );
  });

  it('codes a spending charge via financialsApi.updateTransaction', async () => {
    renderExpanded(spendingCard);
    fireEvent.click(screen.getByRole('button', { name: 'Code program' }));
    await waitFor(() =>
      expect(apiMocks.updateTransaction).toHaveBeenCalledWith(
        'tx-1',
        expect.objectContaining({ function_type: 'program' }),
      ),
    );
  });

  it('redacts vendor and staff names in summary visibility and hides write actions for readOnlyActor', () => {
    const summaryView = renderExpanded(billsCard, { visibility: 'summary' });
    expect(screen.queryByText(/Sunrise Pantry Supply/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    summaryView.unmount();

    const readOnlyView = renderExpanded(billsCard, { readOnlyActor: 'Finance' });
    expect(screen.getByTestId('expanded-readonly-note')).toHaveTextContent(
      'Audit read-only view. Finance can act on this card.',
    );
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    readOnlyView.unmount();
  });
});
