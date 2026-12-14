// useFinancialData Hook
// Central aggregator for financial data from multiple sources
// NO MOCK DATA - returns real data or empty states
//
// On the query cache since D1.8e (docs/engineering/DASHBOARD_PERF_BASELINE.md).
// The effect version re-read financial_transactions on every mount, so each
// re-open of the Finance tab paid the round trip again while the query-based
// readers beside it hit their cache. The key is per org, and because
// financial_transactions is on the workspace realtime bus, a committed change
// invalidates the key rather than waiting out the stale window.

import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient, type QueryStatus } from '@tanstack/react-query';
import { financialsApi } from '@api';
import { queryKeys } from '@lib/queryKeys';
import { useWorkspaceInvalidate } from '@lib/realtime';
import {
  aggregateByCategory,
  calculateExpenseTotals,
  calculateBurnRate,
  calculateRevenueTotals,
} from '@lib/financial';
import {
  FinancialTransaction,
  ExpenseTotals,
  RevenueTotals,
  CashFlowRate,
} from '@/types/financials';

export interface FinancialDataReturn {
  transactions: FinancialTransaction[];
  expenses: Required<ExpenseTotals>;
  revenue: RevenueTotals & typeof EMPTY_FINANCIAL_DATA.revenue;
  cashFlow: CashFlowRate & { netThisMonth?: number };
  loading: boolean;
  error: string | null;
  status: QueryStatus;
  hasData: boolean;
  isEmpty: boolean;
  refetch: () => Promise<void>;
}

const EMPTY_FINANCIAL_DATA = {
  expenses: {
    thisMonth: 0,
    lastMonth: 0,
    ytd: 0,
    byCategory: {},
  },
  revenue: {
    // RevenueTotals base fields (populated by calculateRevenueTotals when there
    // are transactions) ...
    thisMonth: 0,
    ytd: 0,
    restricted: 0,
    unrestricted: 0,
    // ... plus the source breakdown. Both halves are always present so the
    // shape is identical whether or not transactions exist (see merge below).
    donations: { ytd: 0, thisMonth: 0, pending: 0 },
    grants: { awarded: 0, received: 0, pending: 0 },
    events: { ytd: 0, thisMonth: 0 },
    earned: { ytd: 0, thisMonth: 0 },
  },
  cashFlow: {
    avgMonthlyBurn: 0,
    avgWeeklyBurn: 0,
    netThisMonth: 0,
  },
};

const EMPTY_TRANSACTIONS: FinancialTransaction[] = [];

/** Realtime tables whose commits should invalidate this reader. */
const REALTIME_TABLES = ['financial_transactions'] as const;

const STALE_MS = 5 * 60 * 1000;

export const useFinancialData = (nonprofitId: string | undefined): FinancialDataReturn => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.financials.transactions(nonprofitId);

  const query = useQuery({
    queryKey,
    queryFn: async () => {
      try {
        const { data, error: fetchError } = await financialsApi.listTransactions(
          nonprofitId as string,
        );
        if (fetchError) throw fetchError;
        return (data ?? []) as FinancialTransaction[];
      } catch (err) {
        console.error('Error fetching financial data:', err);
        throw err;
      }
    },
    enabled: Boolean(nonprofitId),
    staleTime: STALE_MS,
    retry: false,
  });

  useWorkspaceInvalidate(
    REALTIME_TABLES,
    () => {
      void queryClient.invalidateQueries({ queryKey });
    },
    nonprofitId,
  );

  const transactions = query.data ?? EMPTY_TRANSACTIONS;
  // `isPending` rather than `isLoading`: without an org the effect version sat
  // in its initial loading state forever, and consumers were written for that.
  const loading = query.isPending;
  const error = query.isError
    ? query.error?.message || 'Financial transactions could not be loaded'
    : null;
  const hasData = transactions.length > 0;

  const refetch = useCallback(async () => {
    await query.refetch();
  }, [query]);

  // Calculate real stats from transactions using pure financial functions
  const calculatedData = useMemo(() => {
    if (transactions.length === 0) return null;

    const expenseTotals = calculateExpenseTotals(transactions);
    const revenueTotals = calculateRevenueTotals(transactions);
    const categoryData = aggregateByCategory(transactions, 'expense');
    const burnRate = calculateBurnRate(transactions);

    return {
      expenses: {
        thisMonth: expenseTotals.thisMonth,
        ytd: expenseTotals.ytd,
        byCategory: categoryData.byCategory,
      },
      revenue: {
        thisMonth: revenueTotals.thisMonth,
        ytd: revenueTotals.ytd,
        restricted: revenueTotals.restricted,
        unrestricted: revenueTotals.unrestricted,
      },
      cashFlow: {
        avgMonthlyBurn: burnRate.avgMonthlyBurn,
        avgWeeklyBurn: burnRate.avgWeeklyBurn,
      },
    };
  }, [transactions]);

  // Return real data if available, otherwise empty state (NEVER mock data).
  // Merge per-section so a populated section keeps the empty-state defaults for
  // any field it doesn't compute (e.g. calculateRevenueTotals fills the totals
  // but not the donations/grants/events/earned breakdown). This guarantees a
  // consistent, fully-populated shape in both states; the previous shallow
  // spread replaced whole sections, so `revenue` lost its breakdown when
  // transactions existed and lost its totals when they didn't.
  const data = {
    expenses: {
      ...EMPTY_FINANCIAL_DATA.expenses,
      ...(calculatedData?.expenses ?? {}),
    },
    revenue: {
      ...EMPTY_FINANCIAL_DATA.revenue,
      ...(calculatedData?.revenue ?? {}),
    },
    cashFlow: {
      ...EMPTY_FINANCIAL_DATA.cashFlow,
      ...(calculatedData?.cashFlow ?? {}),
    },
  };

  return {
    transactions,
    expenses: data.expenses,
    revenue: data.revenue,
    cashFlow: data.cashFlow,
    loading,
    error,
    status: query.status,
    hasData,
    isEmpty: query.isSuccess && !hasData,
    refetch,
  };
};
