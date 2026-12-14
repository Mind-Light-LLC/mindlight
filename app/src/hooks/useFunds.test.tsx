import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// ── Mock dependencies ──────────────────────────────────────────────────────
vi.mock('../api', () => ({
  financialsApi: {
    listFunds: vi.fn(),
    listNamedFundBalances: vi.fn(),
    createFund: vi.fn(),
    updateFund: vi.fn(),
    deleteFund: vi.fn(),
  },
}));

vi.mock('../lib/queryKeys', () => ({
  queryKeys: {
    funds: {
      list: (id) => ['funds', 'list', id],
    },
  },
}));

vi.mock('./useCascadeMutation', () => ({
  useCascadeMutation: vi.fn(({ mutationFn }) => ({
    mutate: vi.fn((args) => mutationFn(args)),
    mutateAsync: vi.fn((args) => mutationFn(args)),
    isPending: false,
  })),
}));

import { financialsApi } from '../api';
import { useFunds } from './useFunds';

// ── Fixtures ───────────────────────────────────────────────────────────────
const MOCK_FUNDS = [
  {
    id: 'f-1',
    name: 'General Operations',
    type: 'unrestricted',
    balance: 50000,
    created_at: '2026-01-15',
  },
  {
    id: 'f-2',
    name: 'Youth Programs Grant',
    type: 'temporarily',
    balance: 25000,
    created_at: '2026-02-01',
  },
  {
    id: 'f-3',
    name: 'Endowment Fund',
    type: 'permanently',
    balance: 100000,
    created_at: '2025-06-01',
  },
];

const createWrapper = () => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

// ── Tests ──────────────────────────────────────────────────────────────────
describe('useFunds', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns loading state initially', () => {
    financialsApi.listFunds.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useFunds('np-1'), {
      wrapper: createWrapper(),
    });

    expect(result.current.loading).toBe(true);
    expect(result.current.funds).toEqual([]);
  });

  it('fetches and returns funds on success', async () => {
    financialsApi.listFunds.mockResolvedValue({ data: MOCK_FUNDS, error: null });

    const { result } = renderHook(() => useFunds('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.funds).toEqual(MOCK_FUNDS);
    expect(result.current.error).toBeNull();
  });

  it('calculates totals by fund type', async () => {
    financialsApi.listFunds.mockResolvedValue({ data: MOCK_FUNDS, error: null });

    const { result } = renderHook(() => useFunds('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.totals.unrestricted).toBe(50000);
    expect(result.current.totals.temporarily).toBe(25000);
    expect(result.current.totals.permanently).toBe(100000);
    expect(result.current.totals.total).toBe(175000);
  });

  it('returns empty totals when no funds', async () => {
    financialsApi.listFunds.mockResolvedValue({ data: [], error: null });

    const { result } = renderHook(() => useFunds('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.totals.total).toBe(0);
    expect(result.current.totals.unrestricted).toBe(0);
    expect(result.current.funds).toEqual([]);
  });

  it('does not fetch when nonprofitId is falsy', () => {
    const { result } = renderHook(() => useFunds(null), {
      wrapper: createWrapper(),
    });

    expect(financialsApi.listFunds).not.toHaveBeenCalled();
    expect(result.current.funds).toEqual([]);
  });

  it('exposes addFund function', async () => {
    financialsApi.listFunds.mockResolvedValue({ data: MOCK_FUNDS, error: null });

    const { result } = renderHook(() => useFunds('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(typeof result.current.addFund).toBe('function');
  });

  it('exposes deleteFund function', async () => {
    financialsApi.listFunds.mockResolvedValue({ data: MOCK_FUNDS, error: null });

    const { result } = renderHook(() => useFunds('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(typeof result.current.deleteFund).toBe('function');
  });

  it('exposes updateFund function', async () => {
    financialsApi.listFunds.mockResolvedValue({ data: MOCK_FUNDS, error: null });

    const { result } = renderHook(() => useFunds('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(typeof result.current.updateFund).toBe('function');
  });

  it('addFund calls financialsApi.createFund with correct shape', async () => {
    financialsApi.listFunds.mockResolvedValue({ data: [], error: null });
    financialsApi.createFund.mockResolvedValue({ data: { id: 'f-new' }, error: null });

    const { result } = renderHook(() => useFunds('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.addFund({ name: 'Test', type: 'unrestricted', balance: 1000 });
    });

    expect(financialsApi.createFund).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofit_id: 'np-1',
        name: 'Test',
        type: 'unrestricted',
        balance: 1000,
      }),
    );
  });

  it('deleteFund calls financialsApi.deleteFund', async () => {
    financialsApi.listFunds.mockResolvedValue({ data: MOCK_FUNDS, error: null });
    financialsApi.deleteFund.mockResolvedValue({ error: null });

    const { result } = renderHook(() => useFunds('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.deleteFund('f-1');
    });

    expect(financialsApi.deleteFund).toHaveBeenCalledWith('f-1');
  });

  it('handles error from listFunds', async () => {
    financialsApi.listFunds.mockResolvedValue({ data: null, error: new Error('DB offline') });

    const { result } = renderHook(() => useFunds('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 3000 });

    expect(result.current.error).toBeDefined();
  });

  it('merges ledger-summed rollups from listNamedFundBalances into funds and totals', async () => {
    financialsApi.listFunds.mockResolvedValue({ data: MOCK_FUNDS, error: null });
    financialsApi.listNamedFundBalances.mockResolvedValue({
      data: [
        {
          fund_id: 'f-1',
          nonprofit_id: 'np-1',
          fund_name: 'General Operations',
          fund_type: 'unrestricted',
          status: 'active',
          expires_at: null,
          starting_balance: 50000,
          donation_inflows: 12000,
          ledger_inflows: 3000,
          tagged_expenses: 5000,
          released_amount: 0,
          opening_balance: 65000,
          spent_to_date: 5000,
          remaining_balance: 60000,
        },
        {
          fund_id: 'f-2',
          nonprofit_id: 'np-1',
          fund_name: 'Youth Programs Grant',
          fund_type: 'temporarily',
          status: 'active',
          expires_at: '2026-12-31',
          starting_balance: 25000,
          donation_inflows: 5000,
          ledger_inflows: 0,
          tagged_expenses: 4000,
          released_amount: 6000,
          opening_balance: 30000,
          spent_to_date: 10000,
          remaining_balance: 20000,
        },
        {
          fund_id: 'f-3',
          nonprofit_id: 'np-1',
          fund_name: 'Endowment Fund',
          fund_type: 'permanently',
          status: 'active',
          expires_at: null,
          starting_balance: 100000,
          donation_inflows: 10000,
          ledger_inflows: 0,
          tagged_expenses: 0,
          released_amount: 2000,
          opening_balance: 110000,
          spent_to_date: 2000,
          remaining_balance: 108000,
        },
      ],
      error: null,
    });

    const { result } = renderHook(() => useFunds('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(financialsApi.listNamedFundBalances).toHaveBeenCalledWith('np-1');
    expect(result.current.funds[1]).toMatchObject({
      id: 'f-2',
      starting_balance: 25000,
      donation_inflows: 5000,
      ledger_inflows: 0,
      tagged_expenses: 4000,
      released_amount: 6000,
      opening_balance: 30000,
      spent_to_date: 10000,
      remaining_balance: 20000,
      balance: 20000,
    });
    expect(result.current.totals).toEqual({
      unrestricted: 60000,
      temporarily: 20000,
      permanently: 108000,
      total: 188000,
    });
  });

  it('exposes refetch function', async () => {
    financialsApi.listFunds.mockResolvedValue({ data: MOCK_FUNDS, error: null });

    const { result } = renderHook(() => useFunds('np-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(typeof result.current.refetch).toBe('function');
  });
});
