import { useCallback, useMemo } from 'react';
import { useDonations } from '@hooks/useDonations';
import { useGoals } from '@hooks/useGoals';
import { useFinancialData } from './useFinancialData';
import { useGrants } from '@hooks/useGrants';
import { usePlaidAccounts } from '@hooks/usePlaidAccounts';
import { useFunds } from '@hooks/useFunds';
import { useFinancialAccounts } from './useFinancialAccounts';
import { useConnectorRows } from './useConnectorRows';
import { buildFinancialCompositionRollup } from '../utils/aggregateFinancialComposition';
import { buildCashPosition } from '../utils/cashAccountsModel';

export interface MoneyFlowReadiness {
  state: 'loading' | 'error' | 'ready';
  retry: () => Promise<void>;
}

export const useFinancialsLogic = (
  nonprofit: { id?: string; stripe_account_id?: string } | null | undefined,
) => {
  // The active secondary is no longer state here. Since 2026-09-02 (D1.5b) it
  // lives in `?tab=financials:<id>` through useWorkspaceSubTabNavModel in
  // FinancialsView, with DEFAULT_FINANCIALS_TAB as its default.
  const nonprofitId = nonprofit?.id;

  const {
    stats: donationStats,
    donations: fetchedDonations,
    refetch: refetchDonations,
    error: donationsError,
    status: donationsStatus,
  } = useDonations(nonprofitId);
  const { goals, addGoal, deleteGoal, updateGoal } = useGoals(nonprofitId);
  const {
    expenses,
    revenue: financialRevenue,
    cashFlow,
    transactions,
    refetch: refetchTransactions,
    error: transactionsError,
    status: transactionsStatus,
  } = useFinancialData(nonprofitId);
  const { stats: grantStats, grants: grantsList, error: grantsError } = useGrants(nonprofitId);
  const {
    accounts: plaidAccounts,
    isConnected: plaidConnected,
    lastSync: plaidLastSync,
    error: plaidError,
    refetch: refetchPlaidAccounts,
  } = usePlaidAccounts(nonprofitId);
  const stripeConnected = Boolean(nonprofit?.stripe_account_id);
  // nonprofits.quickbooks_realm_id does not exist (no migration, no generated
  // type), so the old Boolean(nonprofit?.quickbooks_realm_id) was permanently
  // false and QuickBooks never counted as connected anywhere this hook feeds.
  // Truth comes from the canonical connector rows, cached per org (D1.8e).
  const { quickbooksConnected, donorPlatformConnected } = useConnectorRows(nonprofitId);
  const {
    funds,
    totals: fundTotals,
    error: fundsError,
    status: fundsStatus,
    refetch: refetchFunds,
  } = useFunds(nonprofitId);
  const retryMoneyFlow = useCallback(async () => {
    await Promise.all([refetchDonations(), refetchTransactions(), refetchFunds()]);
  }, [refetchDonations, refetchTransactions, refetchFunds]);
  const statuses = [donationsStatus, transactionsStatus, fundsStatus];
  const moneyFlowReadiness: MoneyFlowReadiness = {
    state: !nonprofitId
      ? 'loading'
      : statuses.includes('error')
        ? 'error'
        : statuses.every((status) => status === 'success')
          ? 'ready'
          : 'loading',
    retry: retryMoneyFlow,
  };
  const {
    accounts: cashAccounts,
    refetch: refetchManualAccounts,
    error: accountsError,
  } = useFinancialAccounts(nonprofitId);
  const refetchAccounts = useCallback(
    () => Promise.all([refetchManualAccounts(), refetchPlaidAccounts()]),
    [refetchManualAccounts, refetchPlaidAccounts],
  );

  // A failed read must never render as $0 or as "nothing yet". These flags let
  // Overview say "could not be loaded" instead of painting absence as fact.
  const readFailures = useMemo(
    () => ({
      cash: Boolean(accountsError || plaidError),
      transactions: Boolean(transactionsError),
      revenueMix: Boolean(donationsError || grantsError || fundsError),
    }),
    [accountsError, plaidError, transactionsError, donationsError, grantsError, fundsError],
  );

  const compositionRollup = useMemo(
    () =>
      buildFinancialCompositionRollup({
        donations: fetchedDonations ?? [],
        grants: grantsList ?? [],
        funds: funds ?? [],
        programLabels: {},
      }),
    [fetchedDonations, grantsList, funds],
  );

  const hasIntegrations = !!(
    nonprofit?.stripe_account_id ||
    quickbooksConnected ||
    plaidConnected ||
    (fetchedDonations && fetchedDonations.length > 0) ||
    (funds && funds.length > 0)
  );

  const combinedData = useMemo(() => {
    const cash = buildCashPosition(cashAccounts ?? [], plaidAccounts ?? []);
    const accountsKnown = cash.known && !readFailures.cash;
    // Recorded fund balances are the cash summary when no bank account exists.
    // The card already says Funds fills this in. Bank rows still win when present.
    const fundRegisterIsTheCash =
      !accountsKnown &&
      !readFailures.cash &&
      !cash.issue &&
      !fundsError &&
      Boolean(funds?.length) &&
      (fundTotals?.total ?? 0) > 0;
    const cashPosition = fundRegisterIsTheCash ? (fundTotals?.total ?? 0) : cash.total;
    const manualCashTotal = fundRegisterIsTheCash ? (fundTotals?.total ?? 0) : cash.manualTotal;

    const useFundLedgerForCashSplits = Boolean(funds?.length) && (fundTotals?.total ?? 0) > 0;
    const unrestrictedCash =
      useFundLedgerForCashSplits && fundTotals
        ? fundTotals.unrestricted
        : cash.checking + manualCashTotal;
    const restrictedCash =
      useFundLedgerForCashSplits && fundTotals
        ? fundTotals.temporarily + fundTotals.permanently
        : cash.savings;

    // Runway. When a real fund ledger backs the restricted split, the numerator
    // is unrestricted cash: money a donor restricted is not runway. Only on the
    // plaid_proxy path, where no ledger exists, does total cash get divided,
    // and the provenance layer labels that result an upper bound.
    const monthlyBurn = expenses?.thisMonth || 0;
    const avgMonthlyBurn = cashFlow?.avgMonthlyBurn || monthlyBurn;
    const runwayNumerator = useFundLedgerForCashSplits ? unrestrictedCash : cashPosition;
    const runwayMonths = avgMonthlyBurn > 0 ? (runwayNumerator / avgMonthlyBurn).toFixed(1) : 0;

    // Pending revenue
    const pendingRevenue = (grantStats?.totalPending || 0) + (donationStats?.pendingAmount || 0);

    const cashData = {
      nonprofit_id: nonprofitId,
      bankBalance: cashPosition,
      currency: cash.currency,
      cashKnown: accountsKnown || fundRegisterIsTheCash,
      cashSource: fundRegisterIsTheCash ? ('fund_register' as const) : ('accounts' as const),
      cashIssue: cash.issue,
      cashAsOf: cash.asOf,
      unrestricted: unrestrictedCash,
      restricted: restrictedCash,
      runwayMonths: parseFloat(String(runwayMonths)),
      weeklyForecast: [],
      manualCashTotal,
      restrictionSource: useFundLedgerForCashSplits
        ? ('fund_ledger' as const)
        : ('plaid_proxy' as const),
      // Row counts behind each input, so a figure can say what it read and,
      // more usefully, what read back nothing. Derived here because this hook
      // already holds every source; nothing downstream refetches to explain.
      provenanceCounts: {
        manualAccounts: cash.manualCount,
        plaidAccounts: cash.linkedCount,
        funds: (funds ?? []).length,
        avgMonthlyBurn,
      },
    };

    const revenue = {
      donations: {
        ytd: donationStats?.totalYTD || 0,
        pending: donationStats?.pendingAmount || 0,
        restricted: financialRevenue?.restricted || 0,
        unrestricted: financialRevenue?.unrestricted || 0,
      },
      grants: {
        awarded: grantStats?.totalAwarded || 0,
        received: grantStats?.totalAwarded || 0,
        pending: grantStats?.totalPending || 0,
      },
      events: financialRevenue?.events || { ytd: 0, thisMonth: 0 },
      earned: financialRevenue?.earned || { ytd: 0, thisMonth: 0 },
    };

    return {
      cashData,
      revenue,
      pendingRevenue,
      monthlyBurn,
      usingAnyMockData: false,
    };
  }, [
    nonprofitId,
    financialRevenue,
    donationStats,
    expenses,
    cashFlow,
    grantStats,
    plaidAccounts,
    funds,
    fundTotals,
    readFailures.cash,
    // Read by the provenance counts above; without it the manual/Plaid account
    // split stayed frozen at whatever the first render saw.
    cashAccounts,
    fundsError,
  ]);

  return {
    nonprofitId,
    goals,
    addGoal,
    deleteGoal,
    updateGoal,
    expenses,
    financialTransactions: transactions,
    fetchedDonations,
    refetchDonations,
    funds,
    compositionRollup,
    hasIntegrations,
    plaidConnected,
    quickbooksConnected,
    donorPlatformConnected,
    stripeConnected,
    plaidLastSync,
    readFailures,
    moneyFlowReadiness,
    refetchTransactions,
    refetchAccounts,
    ...combinedData,
  };
};
