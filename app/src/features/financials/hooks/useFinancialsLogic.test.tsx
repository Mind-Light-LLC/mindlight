import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const refresh = vi.hoisted(() => ({ manual: vi.fn(), bank: vi.fn() }));

vi.mock('@hooks/useDonations', () => ({
  useDonations: vi.fn(() => ({
    stats: { totalYTD: 15000, totalThisMonth: 3000, donorCount: 45, pendingAmount: 2000 },
    donations: [{ id: 'd1', amount: 100, status: 'completed' }],
    loading: false,
    usingMockData: false,
  })),
}));

vi.mock('@hooks/useGoals', () => ({
  useGoals: vi.fn(() => ({
    goals: [{ id: 'g1', name: 'Annual Fund', target_amount: 50000, current_amount: 20000 }],
    addGoal: vi.fn(),
    deleteGoal: vi.fn(),
    updateGoal: vi.fn(),
    usingMockData: false,
  })),
}));

vi.mock('./useFinancialData', () => ({
  useFinancialData: vi.fn(() => ({
    expenses: { thisMonth: 8000, ytd: 48000 },
    revenue: {
      donations: { ytd: 15000, thisMonth: 3000, pending: 0 },
      grants: { awarded: 0, received: 0, pending: 0 },
      events: { ytd: 5000, thisMonth: 0 },
      earned: { ytd: 2000, thisMonth: 0 },
    },
    cashFlow: { avgMonthlyBurn: 8000, avgWeeklyBurn: 2000 },
    usingMockData: false,
  })),
}));

vi.mock('@hooks/useGrants', () => ({
  useGrants: vi.fn(() => ({
    grants: [],
    stats: { totalAwarded: 25000, totalPending: 10000, successRate: 60 },
    usingMockData: false,
  })),
}));

vi.mock('@hooks/usePlaidAccounts', () => ({ usePlaidAccounts: vi.fn() }));
vi.mock('./useConnectorRows', () => ({
  useConnectorRows: () => ({ quickbooksConnected: false, donorPlatformConnected: false }),
}));

vi.mock('./useFinancialAccounts', () => ({
  useFinancialAccounts: vi.fn(() => ({
    accounts: [],
    total: 0,
    manualTotal: 0,
    loading: false,
    error: false,
    refetch: refresh.manual,
  })),
}));

vi.mock('@hooks/useFunds', () => ({
  useFunds: vi.fn(() => ({
    funds: [
      { id: 'f1', name: 'General', type: 'unrestricted', balance: 50000 },
      { id: 'f2', name: 'Youth Grant', type: 'temporarily', balance: 25000 },
    ],
    totals: {
      unrestricted: 50000,
      temporarily: 25000,
      permanently: 0,
      total: 75000,
    },
  })),
}));

import { useFinancialsLogic } from '../hooks/useFinancialsLogic';
import { useFunds } from '@hooks/useFunds';
import { usePlaidAccounts } from '@hooks/usePlaidAccounts';
import { useFinancialData } from './useFinancialData';

const FUND_LEDGER_DEFAULT = {
  funds: [
    { id: 'f1', name: 'General', type: 'unrestricted', balance: 50000 },
    { id: 'f2', name: 'Youth Grant', type: 'temporarily', balance: 25000 },
  ],
  totals: { unrestricted: 50000, temporarily: 25000, permanently: 0, total: 75000 },
};
const bankRows = (checking: number, savings: number) =>
  [checking, savings].map((balance, index) => ({
    id: String(index),
    type: 'depository',
    subtype: index ? 'savings' : 'checking',
    balance_current: balance,
    iso_currency_code: 'USD',
    last_balance_update: '2026-03-19T10:00:00Z',
  }));
const PLAID_DEFAULT = {
  accounts: bankRows(50000, 25000),
  refetch: refresh.bank,
  totals: { totalBalance: 75000, checkingBalance: 50000, savingsBalance: 25000 },
  isConnected: true,
  lastSync: new Date('2026-03-19T10:00:00Z'),
};
const FINANCIAL_DATA_DEFAULT = {
  expenses: { thisMonth: 8000, ytd: 48000 },
  revenue: {
    donations: { ytd: 15000, thisMonth: 3000, pending: 0 },
    grants: { awarded: 0, received: 0, pending: 0 },
    events: { ytd: 5000, thisMonth: 0 },
    earned: { ytd: 2000, thisMonth: 0 },
  },
  cashFlow: { avgMonthlyBurn: 8000, avgWeeklyBurn: 2000 },
  usingMockData: false,
};

const createWrapper = () => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

describe('useFinancialsLogic (orchestration)', () => {
  const mockNonprofit = {
    id: 'np-test-1',
    name: 'Test Org',
    stripe_account_id: 'acct_123',
  };
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useFunds).mockImplementation(() => FUND_LEDGER_DEFAULT);
    vi.mocked(usePlaidAccounts).mockImplementation(() => PLAID_DEFAULT);
    vi.mocked(useFinancialData).mockImplementation(() => FINANCIAL_DATA_DEFAULT);
  });
  it('owns no tab state: the active secondary lives in the URL (D1.5b)', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });
    expect('activeTab' in result.current).toBe(false);
    expect('setActiveTab' in result.current).toBe(false);
  });
  it('aggregates cashData from dated USD deposit records', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });
    expect(result.current.cashData.bankBalance).toBe(75000);
    expect(result.current.cashData.unrestricted).toBe(50000);
    expect(result.current.cashData.restricted).toBe(25000);
  });
  it('computes runway from unrestricted cash when a fund ledger backs the split', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });
    expect(result.current.cashData.restrictionSource).toBe('fund_ledger');
    expect(result.current.cashData.runwayMonths).toBeCloseTo(6.3, 1);
  });
  it('shows recorded fund balances when no bank account exists', () => {
    vi.mocked(usePlaidAccounts).mockImplementation(() => ({
      accounts: [],
      refetch: refresh.bank,
      totals: { totalBalance: 0, checkingBalance: 0, savingsBalance: 0 },
      isConnected: false,
      lastSync: null,
    }));
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });
    expect(result.current.cashData.cashKnown).toBe(true);
    expect(result.current.cashData.cashSource).toBe('fund_register');
    expect(result.current.cashData.bankBalance).toBe(75000);
    expect(result.current.cashData.unrestricted).toBe(50000);
    expect(result.current.cashData.restricted).toBe(25000);
  });
  it('computes runway from total cash on the plaid_proxy fallback', () => {
    vi.mocked(useFunds).mockImplementation(() => ({
      funds: [],
      totals: { unrestricted: 0, temporarily: 0, permanently: 0, total: 0 },
    }));
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });
    expect(result.current.cashData.restrictionSource).toBe('plaid_proxy');
    expect(result.current.cashData.runwayMonths).toBeCloseTo(9.4, 1);
  });
  it('shows 4.0 months, not 10.0, for 100k cash with 40k unrestricted and 10k burn', () => {
    vi.mocked(usePlaidAccounts).mockImplementation(() => ({
      ...PLAID_DEFAULT,
      accounts: bankRows(60000, 40000),
      totals: { totalBalance: 100000, checkingBalance: 60000, savingsBalance: 40000 },
    }));
    vi.mocked(useFunds).mockImplementation(() => ({
      funds: [
        { id: 'f1', name: 'General', type: 'unrestricted', balance: 40000 },
        { id: 'f2', name: 'Capital', type: 'permanently', balance: 60000 },
      ],
      totals: { unrestricted: 40000, temporarily: 0, permanently: 60000, total: 100000 },
    }));
    vi.mocked(useFinancialData).mockImplementation(() => ({
      ...FINANCIAL_DATA_DEFAULT,
      cashFlow: { avgMonthlyBurn: 10000, avgWeeklyBurn: 2500 },
    }));
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });
    expect(result.current.cashData.bankBalance).toBe(100000);
    expect(result.current.cashData.unrestricted).toBe(40000);
    expect(result.current.cashData.runwayMonths).toBe(4);
  });
  it('aggregates pending revenue from grants and donations', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });
    expect(result.current.pendingRevenue).toBe(12000);
  });
  it('returns monthlyBurn from expense data', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });
    expect(result.current.monthlyBurn).toBe(8000);
  });
  it('exposes revenue breakdown from multiple sources', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });
    expect(result.current.revenue.donations.ytd).toBe(15000);
    expect(result.current.revenue.grants.awarded).toBe(25000);
    expect(result.current.revenue.events.ytd).toBe(5000);
    expect(result.current.revenue.earned.ytd).toBe(2000);
  });
  it('exposes goals with CRUD functions', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });
    expect(result.current.goals).toHaveLength(1);
    expect(result.current.goals[0].name).toBe('Annual Fund');
    expect(typeof result.current.addGoal).toBe('function');
    expect(typeof result.current.deleteGoal).toBe('function');
    expect(typeof result.current.updateGoal).toBe('function');
  });
  it('detects integrations from Stripe account', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });
    expect(result.current.hasIntegrations).toBe(true);
  });
  it('retries both manual and bank reads', async () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });
    await result.current.refetchAccounts();
    expect(refresh.manual).toHaveBeenCalledOnce();
    expect(refresh.bank).toHaveBeenCalledOnce();
  });
  it('exposes Plaid lastSync timestamp', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });
    expect(result.current.plaidLastSync).toEqual(new Date('2026-03-19T10:00:00Z'));
  });

  it('exposes nonprofitId', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });

    expect(result.current.nonprofitId).toBe('np-test-1');
  });

  it('exposes funds list', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });

    expect(result.current.funds).toHaveLength(2);
  });

  it('exposes fetched donations', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });

    expect(result.current.fetchedDonations).toHaveLength(1);
  });

  it('exposes composition rollup from donations and grants', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });

    expect(result.current.compositionRollup).toBeDefined();
    expect(result.current.compositionRollup.donationRestriction).toBeDefined();
    expect(result.current.compositionRollup.grants).toBeDefined();
  });

  it('marks cash restrictionSource fund_ledger when fund totals apply', () => {
    const { result } = renderHook(() => useFinancialsLogic(mockNonprofit), {
      wrapper: createWrapper(),
    });

    expect(result.current.cashData.restrictionSource).toBe('fund_ledger');
  });

  it('handles null nonprofit gracefully', () => {
    const { result } = renderHook(() => useFinancialsLogic(null), {
      wrapper: createWrapper(),
    });

    expect(result.current.nonprofitId).toBeUndefined();
  });
});
