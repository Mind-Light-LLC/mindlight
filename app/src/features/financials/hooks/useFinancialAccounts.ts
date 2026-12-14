import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { financialsApi } from '@api';
import { queryKeys } from '@lib/queryKeys';
import { summarizeAccountBalances, type FinancialAccount } from '../utils/cashAccountsModel';
export type { FinancialAccount } from '../utils/cashAccountsModel';

export interface UseFinancialAccountsResult {
  accounts: FinancialAccount[];
  /** Available only for a single source and currency. */
  total: number | null;
  manualTotal: number | null;
  groups: ReturnType<typeof summarizeAccountBalances>;
  loading: boolean;
  /** True only when a read genuinely failed, distinct from an empty list. */
  error: boolean;
  refetch: () => Promise<void>;
}

const EMPTY_ACCOUNTS: FinancialAccount[] = [];
const STALE_MS = 5 * 60 * 1000;

/**
 * Reads manual cash/bank accounts (financial_accounts). Surfaces a real read
 * error separately from an empty list, so an outage never renders as "$0 cash".
 *
 * On the query cache since D1.8e: keyed per org, so a re-open of the Finance
 * tab inside the stale window reads the cached rows instead of the table. The
 * writers on the Cash tab still call `refetch` after a save, as before.
 */
export const useFinancialAccounts = (
  nonprofitId: string | undefined | null,
): UseFinancialAccountsResult => {
  const enabled = Boolean(nonprofitId);

  const query = useQuery({
    queryKey: queryKeys.financials.accounts(nonprofitId),
    queryFn: async () => {
      const { data, error: fetchError } = await financialsApi.listFinancialAccounts(
        nonprofitId as string,
      );
      if (fetchError) throw fetchError;
      return Array.isArray(data)
        ? (data as FinancialAccount[]).filter((row) => row.is_active !== false)
        : EMPTY_ACCOUNTS;
    },
    enabled,
    staleTime: STALE_MS,
    retry: false,
  });

  // A failed read must not leave the last good rows on screen as if current.
  const accounts = query.isError ? EMPTY_ACCOUNTS : (query.data ?? EMPTY_ACCOUNTS);
  // Without an org there is nothing to load, and the effect version said so.
  const loading = enabled && query.isPending;

  const refetch = useCallback(async () => {
    if (!enabled) return;
    await query.refetch();
  }, [enabled, query]);

  const groups = useMemo(() => summarizeAccountBalances(accounts), [accounts]);
  const manual = groups.filter((group) => group.source === 'manual');
  const aggregate = (rows: typeof groups): number | null => {
    if (query.isError) return null;
    if (rows.length === 0) return 0;
    return rows.length === 1 && rows[0].currency ? rows[0].amount : null;
  };
  const total = aggregate(groups);
  const manualTotal = aggregate(manual);

  return { accounts, total, manualTotal, groups, loading, error: query.isError, refetch };
};
