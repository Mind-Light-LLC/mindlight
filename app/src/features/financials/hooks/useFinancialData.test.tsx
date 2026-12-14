import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useFinancialData } from './useFinancialData';
import { financialsApi } from '@api';
import { WORKSPACE_DATA_CHANGED_EVENT } from '@lib/realtime';
import type { FinancialTransaction } from '@/types/financials';

vi.mock('@api', () => ({
  financialsApi: {
    listTransactions: vi.fn(),
  },
}));

const listTransactions = financialsApi.listTransactions as ReturnType<typeof vi.fn>;

/** One client per test; a cache hit is only meaningful inside one provider. */
const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

const fireRealtime = (nonprofitId: string, tables: string[]) => {
  window.dispatchEvent(
    new CustomEvent(WORKSPACE_DATA_CHANGED_EVENT, {
      detail: { nonprofitId, tables, changes: [] },
    }),
  );
};

describe('useFinancialData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listTransactions.mockResolvedValue({ data: [], error: null });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('returns empty state when no data exists', async () => {
    const { result } = renderHook(() => useFinancialData('np-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.loading).toBe(false);
    expect(result.current.transactions).toEqual([]);
    expect(result.current.isEmpty).toBe(true);
    expect(result.current.hasData).toBe(false);
    expect(listTransactions).toHaveBeenCalledWith('np-1');
  });

  it('returns calculated financial data when API returns transactions', async () => {
    const transaction_date = new Date().toISOString();
    const mockData: FinancialTransaction[] = [
      {
        id: 'tx-1',
        nonprofit_id: 'np-1',
        amount: 100,
        transaction_date,
        transaction_type: 'expense',
        category: 'Supplies',
      },
      {
        id: 'tx-2',
        nonprofit_id: 'np-1',
        amount: 300,
        transaction_date,
        transaction_type: 'expense',
        category: 'Rent',
      },
      {
        id: 'tx-3',
        nonprofit_id: 'np-1',
        amount: 200,
        transaction_date,
        transaction_type: 'income',
      },
    ];
    listTransactions.mockResolvedValue({ data: mockData, error: null });

    const { result } = renderHook(() => useFinancialData('np-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.transactions).toEqual(mockData);
    expect(result.current.hasData).toBe(true);
    expect(result.current.isEmpty).toBe(false);

    expect(result.current.expenses.thisMonth).toBe(400);
    expect(result.current.expenses.ytd).toBe(400);
    expect(result.current.expenses.byCategory).toEqual({
      supplies: { amount: 100, percentage: 25 },
      rent: { amount: 300, percentage: 75 },
    });

    expect(result.current.revenue.thisMonth).toBe(200);

    expect(result.current.cashFlow.avgMonthlyBurn).toBe(66.67);
  });

  it.each(['relation does not exist', 'Permission denied', ''])(
    'preserves a returned read failure: %s',
    async (message) => {
      listTransactions.mockResolvedValue({ data: null, error: { message } });
      const { result } = renderHook(() => useFinancialData('np-1'), {
        wrapper: createWrapper(),
      });
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(result.current.transactions).toEqual([]);
      expect(result.current.hasData).toBe(false);
      expect(result.current.isEmpty).toBe(false);
      expect(result.current.error).toBe(message || 'Financial transactions could not be loaded');
    },
  );

  it('handles generic exception tracking', async () => {
    listTransactions.mockRejectedValue(new Error('Network error'));

    const { result } = renderHook(() => useFinancialData('np-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBe('Network error');
    expect(result.current.hasData).toBe(false);
    expect(console.error).toHaveBeenCalled();
  });

  it('does not fetch when nonprofitId is missing', () => {
    const { result } = renderHook(() => useFinancialData(undefined), {
      wrapper: createWrapper(),
    });

    // The query is disabled without an org, so the hook stays in its initial
    // loading state and never hits financialsApi.
    expect(result.current.loading).toBe(true);
    expect(listTransactions).not.toHaveBeenCalled();
  });

  it('refetch re-runs the query', async () => {
    const { result } = renderHook(() => useFinancialData('np-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(listTransactions).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.refetch();
    });

    expect(listTransactions).toHaveBeenCalledTimes(2);
  });

  // D1.8e: the reader holds a per-org cache. The effect version re-issued the
  // read on every mount, so each re-open of the Finance tab paid it again.
  it('serves a second mount for the same org from the cache (one read)', async () => {
    const wrapper = createWrapper();
    const first = renderHook(() => useFinancialData('np-1'), { wrapper });
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    first.unmount();

    const second = renderHook(() => useFinancialData('np-1'), { wrapper });
    expect(second.result.current.loading).toBe(false);
    await waitFor(() => expect(second.result.current.transactions).toEqual([]));

    expect(listTransactions).toHaveBeenCalledTimes(1);
  });

  it('keys the cache on the org: a different org issues its own read', async () => {
    const wrapper = createWrapper();
    const a = renderHook(() => useFinancialData('np-1'), { wrapper });
    await waitFor(() => expect(a.result.current.loading).toBe(false));

    const b = renderHook(() => useFinancialData('np-2'), { wrapper });
    await waitFor(() => expect(b.result.current.loading).toBe(false));

    expect(listTransactions).toHaveBeenCalledTimes(2);
    expect(listTransactions).toHaveBeenCalledWith('np-1');
    expect(listTransactions).toHaveBeenCalledWith('np-2');
  });

  it('refetches when the workspace bus reports a financial_transactions change', async () => {
    const { result } = renderHook(() => useFinancialData('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(listTransactions).toHaveBeenCalledTimes(1);

    // Another org's change, or an unrelated table, must not re-issue the read.
    act(() => fireRealtime('np-2', ['financial_transactions']));
    act(() => fireRealtime('np-1', ['donations']));
    expect(listTransactions).toHaveBeenCalledTimes(1);

    act(() => fireRealtime('np-1', ['financial_transactions']));
    await waitFor(() => expect(listTransactions).toHaveBeenCalledTimes(2));
  });
});
