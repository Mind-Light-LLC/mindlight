/**
 * The Finances card page's data (README.md here). One provider reads the page once;
 * cards read it through `useFinanceCardData` and never fetch on their own.
 * - The page's reads: one `useFinancialsLogic` call, plus the cached hooks it is built
 *   on (accounts, linked accounts, funds), which share its cache. Always present.
 * - Card reads: each runs only while a card on the page names it in `reads`, so a
 *   gallery card nobody placed reads nothing. A list read that is off is `idle`.
 * Nothing here draws a face: faces are pure functions of these fields.
 */
import React, { createContext, useContext, useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  costAllocationBasesApi,
  financialsApi,
  grantsApi,
  listDonorPledges,
  orgReportArtifactsApi,
  type PledgeWithInstallments,
} from '@api';
import type { CardModule, CardSizeClass } from '@features/widgets';
import { useFunds } from '@hooks/useFunds';
import { usePlaidAccounts, type PlaidAccountRow } from '@hooks/usePlaidAccounts';
import type { FinancialsSpendingPill } from '@lib/financialsNavigate';
import type { FinancialsNonprofit } from '../financials-view/types';
import { useFinancialAccounts, type FinancialAccount } from '../hooks/useFinancialAccounts';
import { useFinancialsLogic } from '../hooks/useFinancialsLogic';
import { useIncomeChannels, type UseIncomeChannelsResult } from '../hooks/useIncomeChannels';
import { useProgramBudgets, type UseProgramBudgetsResult } from '../hooks/useProgramBudgets';
import { useReportedFinancialSnapshot } from '../hooks/useReportedFinancialSnapshot';
import { useFundWorkplaceData } from '../tabs/fund-accounting-tab/useFundWorkplaceData';
import type { IncomeDonationLike } from '../tabs/income/income-channels/incomeChannelModel';
import {
  useStatementsAvailable,
  type StatementsAvailability,
} from '../tabs/reporting/useStatementsAvailable';
import type { PayrollAllocationRow } from '../tabs/spending/payroll/payrollPeriodModel';
import type { InvoiceRecord } from '../tabs/spending/VendorsInvoicesSection/types';
import type { ReportedFinancialSnapshot } from '../utils/reportedFinancialSnapshotModel';
import type { GiftReadinessLike } from '../utils/reportingReadinessModel';
import { activeBudgetKey, fetchActiveBudget } from './cards/funds/budgetsRead';
import type { FinancePeriod } from './financePeriod';

type Logic = ReturnType<typeof useFinancialsLogic>;

export type FaceSize = CardSizeClass;
export type FaceState = 'loading' | 'error' | 'empty' | 'ready';
export type FinanceCardSpendingPill = FinancialsSpendingPill | 'recurring' | 'bases';

export type FinanceGiftRow = IncomeDonationLike &
  GiftReadinessLike & { fund_id?: string | null; donor_id?: string | null };
export type ExpenseRequestRow = { id: string; status: string; amount: number; created_at?: string };
export type ReportArtifactRow = Awaited<
  ReturnType<typeof orgReportArtifactsApi.list>
>['data'][number];

/** A recurring expense (`recurring_expenses`); `amount` is stored in integer cents. */
export interface RecurringExpenseRow {
  id: string;
  name: string;
  amount: number;
  frequency?: string | null;
  category?: string | null;
  due_day?: number | null;
  notes?: string | null;
  status?: string | null;
  next_due?: string | null;
  allocation_basis?: string | null;
  business_unit?: string | null;
}

export interface CostAllocationBasisRow {
  id: string;
  name: string;
  basis_type: string;
  program_pct: number;
  management_pct: number;
  fundraising_pct: number;
  effective_from: string;
  note?: string | null;
}

export interface GrantApplicationRow {
  id: string;
  title?: string | null;
  funder_name?: string | null;
  status?: string | null;
  amount_requested?: number | null;
  amount_awarded?: number | null;
  deadline?: string | null;
  created_at?: string | null;
}

export type FinanceProgramBudgets = UseProgramBudgetsResult & {
  activeBudget?: { id?: string; name?: string; totalAmount?: number; total_amount?: number } | null;
  lines?: readonly { plannedAmount?: number; planned_amount?: number; planned?: number }[];
};

/** The list reads, by the row each returns. */
export interface FinanceListRows {
  invoices: InvoiceRecord;
  expenseRequests: ExpenseRequestRow;
  payrollAllocations: PayrollAllocationRow;
  reportArtifacts: ReportArtifactRow;
  pledges: PledgeWithInstallments;
  recurringExpenses: RecurringExpenseRow;
  costAllocationBases: CostAllocationBasisRow;
  grants: GrantApplicationRow;
}
type ListRead = keyof FinanceListRows;
/** Every read a card can switch on by naming it. */
export type FinanceCardRead =
  ListRead | 'incomeChannels' | 'fundWorkplace' | 'programBudgets' | 'statements';

/**
 * A Finances card: the shell's module plus the reads its face needs, so the page switches
 * on only what the cards on it name. A card group's `index.ts` lists these.
 */
export type FinanceCardModule = CardModule & { reads?: readonly FinanceCardRead[] };

/** A list read. `idle` while no card names it; a failed read is `error`, never empty. */
export interface FinanceRowsRead<Row> {
  status: 'idle' | 'loading' | 'error' | 'ready';
  rows: readonly Row[];
  retry: () => void;
}

type RowsResult = PromiseLike<{ data?: unknown; error?: unknown }>;
const LIST_READS: { [K in ListRead]: (nonprofitId: string) => RowsResult } = {
  invoices: (id) => financialsApi.listInvoices(id),
  expenseRequests: (id) => financialsApi.listExpenseRequests(id),
  payrollAllocations: (id) => financialsApi.listPayrollAllocations(id),
  reportArtifacts: (id) => orgReportArtifactsApi.list(id),
  pledges: (id) => listDonorPledges(id),
  recurringExpenses: (id) => financialsApi.listRecurringExpenses(id),
  costAllocationBases: (id) => costAllocationBasesApi.listCostAllocationBases(id),
  grants: (id) => grantsApi.listApplications(id),
};
const LIST_NAMES = Object.keys(LIST_READS) as ListRead[];
const NO_ROWS: readonly unknown[] = [];

export interface FinanceCardData {
  nonprofitId: string | null;
  nonprofit: FinancialsNonprofit;
  /**
   * The period chosen at the top of the page. Cards that count over time count only its
   * days; balances and work queues ignore it. Unset outside the page: each face keeps its
   * own default.
   */
  period?: FinancePeriod;
  /** `ready` once gifts, transactions and funds have all loaded. `retry` reads them again. */
  readiness: Logic['moneyFlowReadiness'];
  readFailures: Logic['readFailures'];
  cash: Logic['cashData'];
  /** This calendar month. `cash.provenanceCounts.avgMonthlyBurn` is the six-month average. */
  monthlyBurn: number;
  pendingRevenue: number;
  revenue: Logic['revenue'];
  expenses: Logic['expenses'];
  transactions: Logic['financialTransactions'];
  donations: readonly FinanceGiftRow[];
  funds: Logic['funds'];
  fundTotals: ReturnType<typeof useFunds>['totals'];
  accounts: { manual: readonly FinancialAccount[]; linked: readonly PlaidAccountRow[] };
  compositionRollup: Logic['compositionRollup'];
  connected: { stripe: boolean; plaid: boolean; quickbooks: boolean; donorPlatform: boolean };
  /** The Donors workspace can be opened from here, so a thank-you item has a door. */
  canOpenDonors: boolean;
  refetchAccounts: () => Promise<unknown>;
  incomeChannels: UseIncomeChannelsResult;
  fundWorkplace: ReturnType<typeof useFundWorkplaceData>;
  /** Uncached hook plus active budget summary/lines when `programBudgets` is read. */
  programBudgets: FinanceProgramBudgets;
  statements: StatementsAvailability;
  reportedSnapshots?: readonly ReportedFinancialSnapshot[];
  invoices: FinanceRowsRead<InvoiceRecord>;
  expenseRequests: FinanceRowsRead<ExpenseRequestRow>;
  payrollAllocations: FinanceRowsRead<PayrollAllocationRow>;
  reportArtifacts: FinanceRowsRead<ReportArtifactRow>;
  pledges: FinanceRowsRead<PledgeWithInstallments>;
  recurringExpenses?: FinanceRowsRead<RecurringExpenseRow>;
  costAllocationBases?: FinanceRowsRead<CostAllocationBasisRow>;
  grants?: FinanceRowsRead<GrantApplicationRow>;
  /**
   * Transitional (Wave 2 to Wave 3): legacy tab bodies no longer mount on the card page, so
   * this draws nothing. Kept only so a card still calling it compiles; Wave 3 removes it.
   * @deprecated Use the card's expanded stencil.
   */
  renderTab: (tab: string, spendingPill?: FinanceCardSpendingPill | null) => React.ReactNode;
  /** Goes to the card that holds a Finance tab's work, or the page. */
  navigate: (tab: string, spendingPill?: FinanceCardSpendingPill | null) => void;
  /** Opens another dashboard tab, such as Donors. Null when the shell gave no way to. */
  openDashboardTab: ((tab: string) => void) | null;
}

export const FinanceCardDataContext = createContext<FinanceCardData | null>(null);

export interface FinanceCardDataProviderProps {
  nonprofit: FinancialsNonprofit;
  /** The period chosen at the top of the page. */
  period?: FinancePeriod;
  /** The reads to switch on: everything the cards on the page name. */
  reads?: readonly FinanceCardRead[];
  /** Opens another dashboard tab, such as Donors. The dashboard shell owns it. */
  setDashboardTab?: (tab: string) => void;
  /** A card asked for another Finance tab. The page opens that tab's card. */
  onNavigate?: (tab: string, spendingPill?: FinanceCardSpendingPill | null) => void;
  children: React.ReactNode;
}

const stay = (): void => undefined;
const drawNoTab = (): React.ReactNode => null;

export function FinanceCardDataProvider({
  nonprofit,
  period,
  reads = [],
  setDashboardTab,
  onNavigate = stay,
  children,
}: FinanceCardDataProviderProps) {
  const logic = useFinancialsLogic(nonprofit);
  const nonprofitId = logic.nonprofitId ?? null;
  const manual = useFinancialAccounts(nonprofitId).accounts;
  const linked = usePlaidAccounts(nonprofitId).accounts;
  const fundTotals = useFunds(nonprofitId).totals;

  const wants = (read: FinanceCardRead): boolean => nonprofitId !== null && reads.includes(read);
  // These hooks take no switch, and each reads nothing without an organization.
  const orgFor = (read: FinanceCardRead): string | null => (wants(read) ? nonprofitId : null);
  const incomeChannels = useIncomeChannels({
    nonprofitId: orgFor('incomeChannels'),
    donations: logic.fetchedDonations ?? [],
    grantTotals: logic.compositionRollup?.grants,
    onlineConnected: logic.stripeConnected,
    platformConnected: logic.donorPlatformConnected,
  });
  const fundWorkplace = useFundWorkplaceData(orgFor('fundWorkplace'));
  const rawProgramBudgets = useProgramBudgets(orgFor('programBudgets'));
  const activeBudgetQuery = useQuery({
    queryKey: activeBudgetKey(nonprofitId),
    queryFn: () => fetchActiveBudget(nonprofitId as string),
    enabled: wants('programBudgets') && typeof financialsApi.listBudgets === 'function',
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const programBudgets = useMemo<FinanceProgramBudgets>(() => {
    if (!activeBudgetQuery.data) return rawProgramBudgets;
    return {
      ...rawProgramBudgets,
      activeBudget: activeBudgetQuery.data.budget,
      lines: activeBudgetQuery.data.lines,
    };
  }, [rawProgramBudgets, activeBudgetQuery.data]);
  const statements = useStatementsAvailable(orgFor('statements'));
  const reported = useReportedFinancialSnapshot(nonprofitId, statements !== 'available');
  const lists = useQueries({
    queries: LIST_NAMES.map((name) => ({
      queryKey: ['financials', 'card-grid', name, nonprofitId],
      queryFn: async () => {
        const { data, error } = await LIST_READS[name](nonprofitId as string);
        if (error) throw error;
        return Array.isArray(data) ? (data as unknown[]) : [];
      },
      enabled: wants(name),
      staleTime: 5 * 60 * 1000,
      retry: false,
    })),
  });
  const list = <K extends ListRead>(name: K): FinanceRowsRead<FinanceListRows[K]> => {
    const query = lists[LIST_NAMES.indexOf(name)];
    const status = !wants(name)
      ? 'idle'
      : query.isError
        ? 'error'
        : query.isPending
          ? 'loading'
          : 'ready';
    const rows = (query.data ?? NO_ROWS) as readonly FinanceListRows[K][];
    return { status, rows, retry: () => void query.refetch() };
  };

  const value: FinanceCardData = {
    nonprofitId,
    nonprofit,
    period,
    readiness: logic.moneyFlowReadiness,
    readFailures: logic.readFailures,
    cash: logic.cashData,
    monthlyBurn: logic.monthlyBurn,
    pendingRevenue: logic.pendingRevenue,
    revenue: logic.revenue,
    expenses: logic.expenses,
    transactions: logic.financialTransactions,
    donations: logic.fetchedDonations ?? [],
    funds: logic.funds,
    fundTotals,
    accounts: { manual, linked },
    compositionRollup: logic.compositionRollup,
    connected: {
      stripe: logic.stripeConnected,
      plaid: logic.plaidConnected,
      quickbooks: Boolean(logic.quickbooksConnected),
      donorPlatform: Boolean(logic.donorPlatformConnected),
    },
    canOpenDonors: Boolean(setDashboardTab),
    refetchAccounts: logic.refetchAccounts,
    incomeChannels,
    fundWorkplace,
    programBudgets,
    statements,
    reportedSnapshots: reported.snapshots,
    invoices: list('invoices'),
    expenseRequests: list('expenseRequests'),
    payrollAllocations: list('payrollAllocations'),
    reportArtifacts: list('reportArtifacts'),
    pledges: list('pledges'),
    recurringExpenses: list('recurringExpenses'),
    costAllocationBases: list('costAllocationBases'),
    grants: list('grants'),
    renderTab: drawNoTab,
    navigate: onNavigate,
    openDashboardTab: setDashboardTab ?? null,
  };
  return (
    <FinanceCardDataContext.Provider value={value}>{children}</FinanceCardDataContext.Provider>
  );
}

/** The page's data. Throws outside the provider; a test may set the context directly. */
export function useFinanceCardData(): FinanceCardData {
  const data = useContext(FinanceCardDataContext);
  if (!data) throw new Error('useFinanceCardData is used outside FinanceCardDataProvider.');
  return data;
}
