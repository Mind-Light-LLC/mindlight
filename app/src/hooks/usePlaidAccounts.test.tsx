import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { usePlaidAccounts } from './usePlaidAccounts';
import { financialsApi } from '@api';

vi.mock('@api', () => ({
  financialsApi: {
    listPlaidConnections: vi.fn(),
    listPlaidAccounts: vi.fn(),
    plaidGetAccounts: vi.fn(),
  },
}));

const listPlaidConnections = financialsApi.listPlaidConnections as ReturnType<typeof vi.fn>;
const listPlaidAccounts = financialsApi.listPlaidAccounts as ReturnType<typeof vi.fn>;
const plaidGetAccounts = financialsApi.plaidGetAccounts as ReturnType<typeof vi.fn>;

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

const ACCOUNTS = [
  { id: 'p1', subtype: 'checking', balance_current: 700, last_balance_update: '2026-08-01' },
  { id: 'p2', subtype: 'savings', balance_current: 300, last_balance_update: '2026-08-20' },
  { id: 'p3', subtype: 'credit', balance_current: 50, last_balance_update: '2026-08-10' },
];

describe('usePlaidAccounts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listPlaidConnections.mockResolvedValue({ data: [{ id: 'c1' }], error: null });
    listPlaidAccounts.mockResolvedValue({ data: ACCOUNTS, error: null });
    plaidGetAccounts.mockResolvedValue({ data: null, error: null });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('reads connections and accounts together and derives the totals', async () => {
    const { result } = renderHook(() => usePlaidAccounts('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.isConnected).toBe(true);
    expect(result.current.totals).toEqual({
      totalBalance: 1050,
      checkingBalance: 700,
      savingsBalance: 300,
    });
    expect(result.current.lastSync).toEqual(new Date('2026-08-20'));
    expect(result.current.error).toBeNull();
    expect(listPlaidConnections).toHaveBeenCalledWith('np-1');
    expect(listPlaidAccounts).toHaveBeenCalledWith('np-1');
  });

  it('surfaces a read error as a message', async () => {
    listPlaidAccounts.mockResolvedValue({ data: null, error: new Error('plaid down') });
    const { result } = renderHook(() => usePlaidAccounts('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBe('plaid down');
    expect(result.current.isConnected).toBe(false);
    expect(result.current.totals.totalBalance).toBe(0);
  });

  it('issues nothing without an org', () => {
    renderHook(() => usePlaidAccounts(undefined), { wrapper: createWrapper() });
    expect(listPlaidConnections).not.toHaveBeenCalled();
    expect(listPlaidAccounts).not.toHaveBeenCalled();
  });

  it('refreshBalances asks Plaid, then re-reads the tables', async () => {
    const { result } = renderHook(() => usePlaidAccounts('np-1'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.refreshBalances();
    });

    expect(plaidGetAccounts).toHaveBeenCalledWith({ nonprofitId: 'np-1' });
    expect(listPlaidAccounts).toHaveBeenCalledTimes(2);
    expect(listPlaidConnections).toHaveBeenCalledTimes(2);
    expect(result.current.lastSync!.getTime()).toBeGreaterThan(new Date('2026-08-20').getTime());
  });

  // D1.8e: one key per org holds both reads, so a re-open issues neither.
  it('serves a second mount for the same org from the cache (one read each)', async () => {
    const wrapper = createWrapper();
    const first = renderHook(() => usePlaidAccounts('np-1'), { wrapper });
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    first.unmount();

    const second = renderHook(() => usePlaidAccounts('np-1'), { wrapper });
    expect(second.result.current.loading).toBe(false);
    expect(second.result.current.totals.totalBalance).toBe(1050);
    expect(listPlaidConnections).toHaveBeenCalledTimes(1);
    expect(listPlaidAccounts).toHaveBeenCalledTimes(1);
  });
});
