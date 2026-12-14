import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import {
  FinanceCardDataProvider,
  useFinanceCardData,
  type FinanceCardData,
  type FinanceCardDataProviderProps,
} from './financeCardData';

const fx = vi.hoisted(() => ({
  manual: { id: 'a1', nonprofit_id: 'org-1', name: 'Operating checking', balance: 1200 },
  linked: { id: 'p1', type: 'depository', name: 'Grant account', balance_current: 300 },
  totals: { unrestricted: 900, temporarily: 300, permanently: 0, total: 1200 },
}));
const hooks = vi.hoisted(() => ({
  logic: vi.fn(),
  incomeChannels: vi.fn(() => ({ channels: [], readFailed: false })),
  fundWorkplace: vi.fn(() => ({ classRows: [] })),
  programBudgets: vi.fn(() => ({ rows: [], loading: false, error: false })),
  statements: vi.fn(() => 'no-data'),
}));
const api = vi.hoisted(() => ({
  listInvoices: vi.fn(),
  listExpenseRequests: vi.fn(),
  listPayrollAllocations: vi.fn(),
  listRecurringExpenses: vi.fn(),
  listCostAllocationBases: vi.fn(),
  listApplications: vi.fn(),
  listReports: vi.fn(),
  listDonorPledges: vi.fn(),
}));

vi.mock('@api', () => ({
  financialsApi: {
    listInvoices: api.listInvoices,
    listExpenseRequests: api.listExpenseRequests,
    listPayrollAllocations: api.listPayrollAllocations,
    listRecurringExpenses: api.listRecurringExpenses,
  },
  costAllocationBasesApi: { listCostAllocationBases: api.listCostAllocationBases },
  grantsApi: { listApplications: api.listApplications },
  orgReportArtifactsApi: { list: api.listReports },
  listDonorPledges: api.listDonorPledges,
}));
vi.mock('../hooks/useFinancialsLogic', () => ({ useFinancialsLogic: hooks.logic }));
vi.mock('../hooks/useFinancialAccounts', () => ({
  useFinancialAccounts: () => ({ accounts: [fx.manual] }),
}));
vi.mock('@hooks/usePlaidAccounts', () => ({ usePlaidAccounts: () => ({ accounts: [fx.linked] }) }));
vi.mock('@hooks/useFunds', () => ({ useFunds: () => ({ totals: fx.totals }) }));
vi.mock('../hooks/useIncomeChannels', () => ({ useIncomeChannels: hooks.incomeChannels }));
vi.mock('../hooks/useProgramBudgets', () => ({ useProgramBudgets: hooks.programBudgets }));
vi.mock('../tabs/fund-accounting-tab/useFundWorkplaceData', () => ({
  useFundWorkplaceData: hooks.fundWorkplace,
}));
vi.mock('../tabs/reporting/useStatementsAvailable', () => ({
  useStatementsAvailable: hooks.statements,
}));

const LOGIC = {
  nonprofitId: 'org-1',
  plaidConnected: true,
  quickbooksConnected: false,
  stripeConnected: true,
  donorPlatformConnected: false,
  fetchedDonations: [{ id: 'g1', amount: 50 }],
  financialTransactions: [{ id: 't1', amount: 10, transaction_type: 'expense' }],
  funds: [{ id: 'f1', name: 'Operating', type: 'unrestricted' }],
  compositionRollup: { grants: { awarded: 500, pending: 0, count: 1 } },
  cashData: { bankBalance: 1500, cashKnown: true },
  readFailures: { cash: false, transactions: false, revenueMix: false },
  moneyFlowReadiness: { state: 'ready', retry: vi.fn() },
  monthlyBurn: 100,
  pendingRevenue: 0,
  revenue: { donations: { ytd: 50 } },
  expenses: null,
  refetchAccounts: vi.fn(),
  refetchTransactions: vi.fn(),
};

const seen: { current: FinanceCardData | null } = { current: null };

function Probe({ tab, pill }: { tab?: string; pill?: 'vendors' }) {
  const data = useFinanceCardData();
  seen.current = data;
  return tab ? (
    <button type="button" data-testid="go" onClick={() => data.navigate(tab, pill)}>
      {tab}
    </button>
  ) : null;
}

function renderPage(props: Partial<FinanceCardDataProviderProps> = {}, probe = <Probe />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FinanceCardDataProvider nonprofit={{ id: 'org-1' }} {...props}>
        {probe}
      </FinanceCardDataProvider>
    </QueryClientProvider>,
  );
}

const data = (): FinanceCardData => {
  if (!seen.current) throw new Error('nothing rendered');
  return seen.current;
};

beforeEach(() => {
  hooks.logic.mockReturnValue(LOGIC);
  api.listInvoices.mockResolvedValue({ data: [{ id: 'i1', status: 'pending' }], error: null });
  api.listRecurringExpenses.mockResolvedValue({
    data: [{ id: 'r1', name: 'Rent', amount: 250000, frequency: 'monthly', status: 'active' }],
    error: null,
  });
  api.listCostAllocationBases.mockResolvedValue({
    data: [
      {
        id: 'b1',
        name: 'FTE split',
        basis_type: 'fte',
        program_pct: 80,
        management_pct: 15,
        fundraising_pct: 5,
        effective_from: '2026-01-01',
      },
    ],
    error: null,
  });
  api.listApplications.mockResolvedValue({
    data: [{ id: 'ga1', title: 'Youth Award', status: 'awarded', amount_awarded: 50000 }],
    error: null,
  });
  api.listReports.mockResolvedValue({ data: [], hasMore: false, error: new Error('denied') });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  seen.current = null;
});

describe('FinanceCardDataProvider', () => {
  it("hands every card the page's chosen period, and none when the page sets none", () => {
    renderPage({ period: 'quarter' });
    expect(data().period).toBe('quarter');
    cleanup();
    renderPage();
    expect(data().period).toBeUndefined();
  });

  it("hands every card the page's reads from one useFinancialsLogic call", () => {
    renderPage({ setDashboardTab: vi.fn() });
    expect(hooks.logic).toHaveBeenCalledWith({ id: 'org-1' });
    expect(data()).toMatchObject({
      nonprofitId: 'org-1',
      cash: LOGIC.cashData,
      transactions: LOGIC.financialTransactions,
      donations: LOGIC.fetchedDonations,
      funds: LOGIC.funds,
      fundTotals: fx.totals,
      accounts: { manual: [fx.manual], linked: [fx.linked] },
      readiness: LOGIC.moneyFlowReadiness,
      connected: { stripe: true, plaid: true, quickbooks: false, donorPlatform: false },
      canOpenDonors: true,
    });
  });

  it('reads nothing for a card nobody placed', () => {
    renderPage();
    for (const hook of [hooks.fundWorkplace, hooks.programBudgets, hooks.statements]) {
      expect(hook).toHaveBeenLastCalledWith(null);
    }
    expect(hooks.incomeChannels).toHaveBeenLastCalledWith(
      expect.objectContaining({ nonprofitId: null }),
    );
    expect(api.listInvoices).not.toHaveBeenCalled();
    expect(data().invoices.status).toBe('idle');
    expect(data().canOpenDonors).toBe(false);
  });

  it('switches a read on while a card on the page names it', async () => {
    renderPage({
      reads: [
        'invoices',
        'recurringExpenses',
        'costAllocationBases',
        'grants',
        'incomeChannels',
        'statements',
      ],
    });
    expect(hooks.incomeChannels).toHaveBeenLastCalledWith({
      nonprofitId: 'org-1',
      donations: LOGIC.fetchedDonations,
      grantTotals: LOGIC.compositionRollup.grants,
      onlineConnected: true,
      platformConnected: false,
    });
    expect(hooks.statements).toHaveBeenLastCalledWith('org-1');
    await waitFor(() => expect(data().invoices.status).toBe('ready'));
    await waitFor(() => expect(data().recurringExpenses?.status).toBe('ready'));
    await waitFor(() => expect(data().costAllocationBases?.status).toBe('ready'));
    await waitFor(() => expect(data().grants?.status).toBe('ready'));
    expect(api.listInvoices).toHaveBeenCalledWith('org-1');
    expect(api.listRecurringExpenses).toHaveBeenCalledWith('org-1');
    expect(api.listCostAllocationBases).toHaveBeenCalledWith('org-1');
    expect(api.listApplications).toHaveBeenCalledWith('org-1');
    expect(data().invoices.rows).toEqual([{ id: 'i1', status: 'pending' }]);
    expect(data().recurringExpenses?.rows).toHaveLength(1);
    expect(data().costAllocationBases?.rows).toHaveLength(1);
    expect(data().grants?.rows).toHaveLength(1);
    expect(api.listExpenseRequests).not.toHaveBeenCalled();
  });

  it('reports a failed list read as an error, never as no rows', async () => {
    renderPage({ reads: ['reportArtifacts'] });
    await waitFor(() => expect(data().reportArtifacts.status).toBe('error'));
    expect(data().reportArtifacts.rows).toEqual([]);
  });

  it('hands a card door to the page, with its Spending pill', () => {
    const onNavigate = vi.fn();
    renderPage({ onNavigate }, <Probe tab="spending" pill="vendors" />);
    fireEvent.click(screen.getByTestId('go'));
    expect(onNavigate).toHaveBeenCalledWith('spending', 'vendors');
  });

  it('no longer mounts a legacy tab body', () => {
    renderPage();
    expect(data().renderTab('spending')).toBeNull();
  });

  it('refuses to be read outside the provider', () => {
    // React rethrows render errors through the page in development; keep them off the log.
    const swallow = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener('error', swallow);
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Probe />)).toThrow('outside FinanceCardDataProvider');
    quiet.mockRestore();
    window.removeEventListener('error', swallow);
  });
});
