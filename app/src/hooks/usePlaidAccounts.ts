// usePlaidAccounts Hook
// Fetches and manages Plaid-connected bank accounts for a nonprofit
//
// On the query cache since D1.8e (docs/engineering/DASHBOARD_PERF_BASELINE.md):
// one key per org holds both the connections and the accounts, so a re-open of
// the Finance tab inside the stale window issues neither read. `refreshBalances`
// still asks Plaid for fresh balances and then re-reads the tables.

import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { financialsApi } from '@api';
import { queryKeys } from '@lib/queryKeys';

export interface PlaidAccountRow {
  id?: string;
  subtype?: string | null;
  balance_current?: number | null;
  last_balance_update?: string | null;
  [key: string]: unknown;
}

export interface PlaidConnectionRow {
  id?: string;
  [key: string]: unknown;
}

export interface PlaidTotals {
  totalBalance: number;
  checkingBalance: number;
  savingsBalance: number;
}

interface PlaidSnapshot {
  connections: PlaidConnectionRow[];
  accounts: PlaidAccountRow[];
}

const EMPTY_SNAPSHOT: PlaidSnapshot = { connections: [], accounts: [] };
const STALE_MS = 5 * 60 * 1000;

const sumBalances = (rows: PlaidAccountRow[]): number =>
  rows.reduce((sum, a) => sum + (a.balance_current || 0), 0);

export const usePlaidAccounts = (nonprofitId: string | undefined | null) => {
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);

  const query = useQuery({
    queryKey: queryKeys.financials.plaid(nonprofitId),
    queryFn: async (): Promise<PlaidSnapshot> => {
      try {
        // Connections and accounts are both keyed on the org and neither read
        // needs the other's result, so they go out together. Until D1.8d the
        // accounts read waited on the connections round trip for no data
        // reason, one of the later waves in the Finance tab's warm-session
        // waterfall (docs/engineering/DASHBOARD_PERF_BASELINE.md).
        const [{ data: connData, error: connError }, { data: acctData, error: acctError }] =
          await Promise.all([
            financialsApi.listPlaidConnections(nonprofitId as string),
            financialsApi.listPlaidAccounts(nonprofitId as string),
          ]);
        if (connError) throw connError;
        if (acctError) throw acctError;
        return {
          connections: (connData ?? []) as PlaidConnectionRow[],
          accounts: (acctData ?? []) as PlaidAccountRow[],
        };
      } catch (err) {
        console.error('Error fetching Plaid accounts:', err);
        throw err;
      }
    },
    enabled: Boolean(nonprofitId),
    staleTime: STALE_MS,
    retry: false,
  });

  const snapshot = query.data ?? EMPTY_SNAPSHOT;
  const { accounts, connections } = snapshot;

  // Calculated totals
  const totals = useMemo<PlaidTotals>(
    () => ({
      totalBalance: sumBalances(accounts),
      checkingBalance: sumBalances(accounts.filter((a) => a.subtype === 'checking')),
      savingsBalance: sumBalances(accounts.filter((a) => a.subtype === 'savings')),
    }),
    [accounts],
  );

  // Last sync time: the newest balance update across the accounts, or the
  // moment a manual refresh completed, whichever is later.
  const lastSync = useMemo<Date | null>(() => {
    let latest: Date | null = null;
    if (accounts.length > 0) {
      latest = accounts.reduce((acc, acct) => {
        const syncTime = new Date(acct.last_balance_update || 0);
        return syncTime > acc ? syncTime : acc;
      }, new Date(0));
    }
    if (refreshedAt && (!latest || refreshedAt > latest)) return refreshedAt;
    return latest;
  }, [accounts, refreshedAt]);

  const refetch = useCallback(async () => {
    if (!nonprofitId) return;
    await query.refetch();
  }, [nonprofitId, query]);

  // Refresh balances from Plaid, then re-read the tables for the updated rows.
  const refreshBalances = useCallback(async () => {
    if (!nonprofitId) return;
    try {
      setRefreshing(true);
      setRefreshError(null);
      const { error: fnError } = await financialsApi.plaidGetAccounts({ nonprofitId });
      if (fnError) throw fnError;
      await query.refetch();
      setRefreshedAt(new Date());
    } catch (err) {
      console.error('Error refreshing Plaid balances:', err);
      setRefreshError((err as Error)?.message ?? String(err));
    } finally {
      setRefreshing(false);
    }
  }, [nonprofitId, query]);

  const queryError = query.error ? ((query.error as Error).message ?? String(query.error)) : null;

  return {
    accounts,
    connections,
    totals,
    // `isPending` rather than `isLoading`: without an org the effect version
    // never left its initial loading state, and nothing downstream reads it.
    loading: query.isPending || refreshing,
    error: refreshError ?? queryError,
    lastSync,
    // Check if any bank is connected
    isConnected: connections.length > 0,
    refetch,
    refreshBalances,
  };
};
