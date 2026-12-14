/**
 * The Finance tab's first-render fan-out, pinned.
 *
 * D0.2 measured the tab as a 14-query waterfall settling at 4.2 s on a warm
 * session (docs/engineering/DASHBOARD_PERF_BASELINE.md). This test renders the
 * real logic hook against a mocked `@api` where nothing ever resolves, and
 * asserts the SET of reads that go out on the first render, before any result
 * comes back. A read that appears here is in the first wave; a read that does
 * not is waiting on something. Before D1.8d the Plaid accounts read waited on
 * the Plaid connections read for no data reason (8 reads in the first wave);
 * it now goes out beside it (9).
 *
 * The wall-clock number is not measurable from a worktree; it is re-taken on
 * production after the next batch land.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const { pending } = vi.hoisted(() => ({
  pending: () => new Promise<never>(() => {}),
}));

vi.mock('@api', () => ({
  financialsApi: {
    listAllDonations: vi.fn(pending),
    listGoals: vi.fn(pending),
    listTransactions: vi.fn(pending),
    listPlaidConnections: vi.fn(pending),
    listPlaidAccounts: vi.fn(pending),
    listFunds: vi.fn(pending),
    listFinancialAccounts: vi.fn(pending),
  },
  grantsApi: {
    list: vi.fn(pending),
  },
  integrationsApi: {
    listConnectorRows: vi.fn(pending),
  },
}));

import { financialsApi, grantsApi, integrationsApi } from '@api';
import { useFinancialsLogic } from './useFinancialsLogic';

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

/** Every read the hook can issue, by the name the assertion reports. */
const READS: Record<string, ReturnType<typeof vi.fn>> = {
  donations: financialsApi.listAllDonations as ReturnType<typeof vi.fn>,
  nonprofit_goals: financialsApi.listGoals as ReturnType<typeof vi.fn>,
  financial_transactions: financialsApi.listTransactions as ReturnType<typeof vi.fn>,
  plaid_connections: financialsApi.listPlaidConnections as ReturnType<typeof vi.fn>,
  plaid_accounts: financialsApi.listPlaidAccounts as ReturnType<typeof vi.fn>,
  nonprofit_funds: financialsApi.listFunds as ReturnType<typeof vi.fn>,
  financial_accounts: financialsApi.listFinancialAccounts as ReturnType<typeof vi.fn>,
  nonprofit_grants: grantsApi.list as ReturnType<typeof vi.fn>,
  integration_connectors: integrationsApi.listConnectorRows as ReturnType<typeof vi.fn>,
};

const firedReads = () =>
  Object.entries(READS)
    .filter(([, fn]) => fn.mock.calls.length > 0)
    .map(([name]) => name)
    .sort();

describe('useFinancialsLogic first-render fan-out', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('issues every independent read on the first render, before any resolves', () => {
    renderHook(() => useFinancialsLogic({ id: 'np-1' }), { wrapper: createWrapper() });

    // M = 9. Before D1.8d this was 8: plaid_accounts was absent because it
    // awaited plaid_connections inside usePlaidAccounts.
    expect(firedReads()).toEqual([
      'donations',
      'financial_accounts',
      'financial_transactions',
      'integration_connectors',
      'nonprofit_funds',
      'nonprofit_goals',
      'nonprofit_grants',
      'plaid_accounts',
      'plaid_connections',
    ]);
    expect(firedReads()).toHaveLength(9);
  });

  it('issues each read exactly once and scoped to the org', () => {
    renderHook(() => useFinancialsLogic({ id: 'np-1' }), { wrapper: createWrapper() });

    for (const [name, fn] of Object.entries(READS)) {
      expect(fn, name).toHaveBeenCalledTimes(1);
      expect(fn, name).toHaveBeenCalledWith('np-1');
    }
  });

  it('issues nothing without an org', () => {
    renderHook(() => useFinancialsLogic(null), { wrapper: createWrapper() });

    expect(firedReads()).toEqual([]);
  });
});
