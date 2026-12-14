import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useFinancialAccounts } from './useFinancialAccounts';
import { financialsApi } from '@api';

vi.mock('@api', () => ({
  financialsApi: {
    listFinancialAccounts: vi.fn(),
  },
}));

const listFinancialAccounts = financialsApi.listFinancialAccounts as ReturnType<typeof vi.fn>;

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

const ROWS = [
  {
    id: 'a1',
    nonprofit_id: 'np-1',
    name: 'Operating',
    balance: 1000,
    currency: 'USD',
    plaid_account_id: null,
  },
  {
    id: 'a2',
    nonprofit_id: 'np-1',
    name: 'Reserve',
    balance: '250.5',
    currency: 'USD',
    plaid_account_id: null,
  },
  {
    id: 'a3',
    nonprofit_id: 'np-1',
    name: 'Linked',
    balance: 400,
    currency: 'USD',
    plaid_account_id: 'plaid-1',
  },
];

describe('useFinancialAccounts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listFinancialAccounts.mockResolvedValue({ data: ROWS, error: null });
  });

  it('keeps manual and bank sources separate even in one currency', async () => {
    const { result } = renderHook(() => useFinancialAccounts('np-1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.accounts).toHaveLength(3);
    expect(result.current.total).toBeNull();
    expect(result.current.manualTotal).toBe(1250.5);
    expect(result.current.groups).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: 'manual', currency: 'USD', amount: 1250.5 }),
        expect.objectContaining({ source: 'bank', currency: 'USD', amount: 400 }),
      ]),
    );
    expect(result.current.error).toBe(false);
    expect(listFinancialAccounts).toHaveBeenCalledWith('np-1');
  });

  it('reports a failed read as an error, never as an empty list', async () => {
    listFinancialAccounts.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const { result } = renderHook(() => useFinancialAccounts('np-1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBe(true);
    expect(result.current.accounts).toEqual([]);
    expect(result.current.total).toBeNull();
    expect(result.current.manualTotal).toBeNull();
  });

  it.each([
    [null, 'missing'],
    ['CAD', 'mixed'],
  ])('withholds a total with %s currency (%s)', async (currency) => {
    listFinancialAccounts.mockResolvedValue({
      data: [ROWS[0], { ...ROWS[1], currency }],
      error: null,
    });
    const { result } = renderHook(() => useFinancialAccounts('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.total).toBeNull();
    expect(result.current.manualTotal).toBeNull();
  });

  it('keeps a recorded zero distinct from an unavailable amount', async () => {
    listFinancialAccounts.mockResolvedValue({ data: [{ ...ROWS[0], balance: 0 }], error: null });
    const { result } = renderHook(() => useFinancialAccounts('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.total).toBe(0);
    expect(result.current.manualTotal).toBe(0);
  });

  it('does nothing without an org and is not loading', () => {
    const { result } = renderHook(() => useFinancialAccounts(null), { wrapper: createWrapper() });
    expect(result.current.loading).toBe(false);
    expect(result.current.accounts).toEqual([]);
    expect(listFinancialAccounts).not.toHaveBeenCalled();
  });

  it('refetch re-reads the table', async () => {
    const { result } = renderHook(() => useFinancialAccounts('np-1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.refetch();
    });
    expect(listFinancialAccounts).toHaveBeenCalledTimes(2);
  });

  // D1.8e: the reader holds a per-org cache.
  it('serves a second mount for the same org from the cache (one read)', async () => {
    const wrapper = createWrapper();
    const first = renderHook(() => useFinancialAccounts('np-1'), { wrapper });
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    first.unmount();

    const second = renderHook(() => useFinancialAccounts('np-1'), { wrapper });
    expect(second.result.current.loading).toBe(false);
    expect(second.result.current.total).toBeNull();
    expect(second.result.current.manualTotal).toBe(1250.5);
    expect(listFinancialAccounts).toHaveBeenCalledTimes(1);
  });
});
