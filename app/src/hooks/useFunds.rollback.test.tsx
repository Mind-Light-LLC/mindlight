/**
 * useFunds optimistic-rollback coverage.
 *
 * The sibling `useFunds.test.tsx` mocks `useCascadeMutation`, so the real
 * `onMutate` snapshot + `onError` rollback wiring in `useFunds.ts` is never
 * executed there. These tests do the opposite: they leave `useCascadeMutation`
 * real (mocking only the data layer) so the optimistic cache writes and the
 * failure rollback run against a genuine `QueryClient`.
 *
 * Regression guard for the empty-cache rollback bug where a failed mutation
 * could leave a phantom `temp-` fund in the cache: when `previous` is
 * `undefined` (no funds query has resolved yet), `setQueryData(key, undefined)`
 * is a no-op in TanStack Query v5, so the optimistic state was never restored.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// ── Mock only the data layer ───────────────────────────────────────────────
// `useCascadeMutation` is intentionally left real so onMutate/onError/onSettled
// run against a live QueryClient.
vi.mock('../api', () => ({
  financialsApi: {
    listFunds: vi.fn(),
    createFund: vi.fn(),
    updateFund: vi.fn(),
    deleteFund: vi.fn(),
  },
}));

vi.mock('../lib/queryKeys', () => ({
  queryKeys: {
    funds: { list: (id: unknown) => ['funds', 'list', id] },
  },
}));

// Keep cascade keys empty so onSettled invalidation only touches the funds key
// and never reaches into a (mocked, partial) queryKeys shape.
vi.mock('../lib/cascadeMap', () => ({
  CASCADE_MAP: { funds: () => [] },
}));

import { financialsApi } from '../api';
import { useFunds } from './useFunds';

// ── Fixtures ───────────────────────────────────────────────────────────────
const FUNDS_KEY = ['funds', 'list', 'np-1'];
const OFFLINE = new Error('network offline');

const PRIOR_FUNDS = [
  { id: 'f-1', name: 'General', type: 'unrestricted', balance: 50000, created_at: '2026-01-15' },
  { id: 'f-2', name: 'Youth Grant', type: 'temporarily', balance: 25000, created_at: '2026-02-01' },
];

// ── Helpers ────────────────────────────────────────────────────────────────
const createWrapper = () => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return {
    wrapper: ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: qc }, children),
    queryClient: qc,
  };
};

const renderFunds = (nonprofitId = 'np-1') => {
  const { wrapper, queryClient } = createWrapper();
  const { result } = renderHook(() => useFunds(nonprofitId), { wrapper });
  return { result, queryClient };
};

const waitForSettled = (result: any) =>
  waitFor(() => expect(result.current.loading).toBe(false), { timeout: 3000 });

const hasTempFund = (funds: any[]) =>
  Array.isArray(funds) && funds.some((f) => String(f?.id).startsWith('temp-'));

// ── Tests ──────────────────────────────────────────────────────────────────
describe('useFunds optimistic rollback', () => {
  beforeEach(() => vi.clearAllMocks());

  // ── Add Fund ────────────────────────────────────────────────────────────
  describe('addFund', () => {
    it('drops the phantom temp fund when create fails and there was no prior cache (previous === undefined)', async () => {
      // Persistent outage: the funds fetch never resolves successfully, so the
      // optimistic snapshot captured in onMutate is `undefined`.
      financialsApi.listFunds.mockRejectedValue(OFFLINE);
      financialsApi.createFund.mockRejectedValue(OFFLINE);

      const { result, queryClient } = renderFunds();
      await waitForSettled(result);

      await act(async () => {
        const res = await result.current.addFund({
          name: 'Phantom',
          type: 'unrestricted',
          balance: 500,
        });
        expect(res.success).toBe(false);
      });

      // No phantom `temp-` fund survives the failed mutation.
      await waitFor(() => expect(hasTempFund(result.current.funds)).toBe(false), {
        timeout: 3000,
      });
      expect(result.current.funds).toEqual([]);
      // The phantom balance must not inflate the cash-position feed.
      expect(result.current.totals.total).toBe(0);
      expect(result.current.totals.unrestricted).toBe(0);
      expect(result.current.totals.permanently).toBe(0);
      // The optimistic cache entry is removed, not retained as "last good data".
      expect(queryClient.getQueryData(FUNDS_KEY)).toBeUndefined();
    });

    it('restores the prior fund list when create fails and a snapshot existed (previous !== undefined)', async () => {
      financialsApi.listFunds.mockResolvedValue({ data: PRIOR_FUNDS, error: null });
      financialsApi.createFund.mockRejectedValue(OFFLINE);

      const { result, queryClient } = renderFunds();
      await waitForSettled(result);

      await act(async () => {
        const res = await result.current.addFund({
          name: 'New',
          type: 'unrestricted',
          balance: 500,
        });
        expect(res.success).toBe(false);
      });

      // Pre-existing list restored exactly; no temp fund, no inflation.
      await waitFor(() => expect(hasTempFund(result.current.funds)).toBe(false), {
        timeout: 3000,
      });
      expect(result.current.funds).toEqual(PRIOR_FUNDS);
      expect(result.current.totals.total).toBe(75000);
      expect(queryClient.getQueryData(FUNDS_KEY)).toEqual(PRIOR_FUNDS);
    });

    it('does not leak a temp fund on a successful add (happy-path no regression)', async () => {
      financialsApi.listFunds.mockResolvedValue({ data: [], error: null });
      financialsApi.createFund.mockResolvedValue({ data: { id: 'f-new' }, error: null });

      const { result } = renderFunds();
      await waitForSettled(result);

      await act(async () => {
        const res = await result.current.addFund({
          name: 'New',
          type: 'unrestricted',
          balance: 1000,
        });
        expect(res.success).toBe(true);
      });

      // Invalidation refetch replaces the optimistic temp with server data.
      await waitFor(() => expect(hasTempFund(result.current.funds)).toBe(false), {
        timeout: 3000,
      });
    });
  });

  // ── Update Fund ────────────────────────────────────────────────────────
  describe('updateFund', () => {
    it('clears the spurious optimistic cache entry when update fails and there was no prior cache', async () => {
      financialsApi.listFunds.mockRejectedValue(OFFLINE);
      financialsApi.updateFund.mockRejectedValue(OFFLINE);

      const { result, queryClient } = renderFunds();
      await waitForSettled(result);

      await act(async () => {
        const res = await result.current.updateFund('f-99', { balance: 999 });
        expect(res.success).toBe(false);
      });

      // Without a real snapshot the optimistic write produced an empty array;
      // the failed mutation must not leave that spurious entry behind.
      await waitFor(() => expect(queryClient.getQueryData(FUNDS_KEY)).toBeUndefined(), {
        timeout: 3000,
      });
      expect(result.current.funds).toEqual([]);
      expect(result.current.totals.total).toBe(0);
    });

    it('reverts the optimistic field change when update fails and a snapshot existed', async () => {
      financialsApi.listFunds.mockResolvedValue({ data: PRIOR_FUNDS, error: null });
      financialsApi.updateFund.mockRejectedValue(OFFLINE);

      const { result, queryClient } = renderFunds();
      await waitForSettled(result);

      await act(async () => {
        const res = await result.current.updateFund('f-1', { balance: 999999 });
        expect(res.success).toBe(false);
      });

      // Snapshotted balances restored; the 999999 never reaches totals.
      await waitFor(() => expect(result.current.totals.total).toBe(75000), { timeout: 3000 });
      expect(result.current.funds).toEqual(PRIOR_FUNDS);
      expect(queryClient.getQueryData(FUNDS_KEY)).toEqual(PRIOR_FUNDS);
    });
  });

  // ── Delete Fund ────────────────────────────────────────────────────────
  describe('deleteFund', () => {
    it('clears the spurious optimistic cache entry when delete fails and there was no prior cache', async () => {
      financialsApi.listFunds.mockRejectedValue(OFFLINE);
      financialsApi.deleteFund.mockRejectedValue(OFFLINE);

      const { result, queryClient } = renderFunds();
      await waitForSettled(result);

      await act(async () => {
        const res = await result.current.deleteFund('f-99');
        expect(res.success).toBe(false);
      });

      await waitFor(() => expect(queryClient.getQueryData(FUNDS_KEY)).toBeUndefined(), {
        timeout: 3000,
      });
      expect(result.current.funds).toEqual([]);
      expect(result.current.totals.total).toBe(0);
    });

    it('restores the deleted fund when delete fails and a snapshot existed', async () => {
      financialsApi.listFunds.mockResolvedValue({ data: PRIOR_FUNDS, error: null });
      financialsApi.deleteFund.mockRejectedValue(OFFLINE);

      const { result, queryClient } = renderFunds();
      await waitForSettled(result);

      await act(async () => {
        const res = await result.current.deleteFund('f-1');
        expect(res.success).toBe(false);
      });

      await waitFor(() => expect(result.current.funds).toHaveLength(2), { timeout: 3000 });
      expect(result.current.funds).toEqual(PRIOR_FUNDS);
      expect(result.current.totals.total).toBe(75000);
      expect(queryClient.getQueryData(FUNDS_KEY)).toEqual(PRIOR_FUNDS);
    });
  });
});
