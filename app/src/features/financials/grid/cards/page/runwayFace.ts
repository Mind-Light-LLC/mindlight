/**
 * Cash on hand (`runway`): visual-first face model across all size classes.
 * Derives effective monthly burn from ledger history, active recurring expenses
 * (cents to dollars), or planned annual budgets / reported statements, and surfaces
 * restricted fund balances and 12-point spend-down trajectories when unrestricted cash is zero.
 */
import type {
  FaceSize,
  FaceState,
  FinanceCardData,
  RecurringExpenseRow,
} from '../../financeCardData';
import { cashBalanceDate } from '../../../utils/cashAccountsModel';
import { daysCashIsTrustworthy, deriveDaysCashOnHand } from '../../../utils/daysCashOnHand';
import { deriveInKindTotals } from '../../../utils/inKindTotals';

type RunwayField = 'readiness' | 'readFailures' | 'cash' | 'monthlyBurn' | 'transactions';
export type RunwayFaceInput = Pick<
  FinanceCardData,
  RunwayField | 'donations' | 'funds' | 'accounts'
> &
  Partial<Pick<FinanceCardData, 'recurringExpenses' | 'programBudgets' | 'reportedSnapshots'>>;

export interface RunwayFace {
  state: FaceState;
  /** Headline metric: months of free cash, or dollars with a concise unit label. */
  figure: { value: number; unit: 'months' | 'usd'; label?: string } | null;
  /** Concise factual subline under the number (never repeats the unit label). */
  line: string;
  /** Data-integrity note when needed (such as account reconciliation or uncoded in-kind). */
  note: string | null;
  /** Wide and up: what is set aside in restricted funds alongside free cash. */
  detail: string | null;
  /** Retained as null now that every ready state draws a real visual chart. */
  missing: string | null;
  /** Trajectory series rendered with V8Area. */
  series: readonly number[];
  /** Axis labels paired with `series`. */
  axis: readonly string[];
  /** Large: each cash account, largest first. */
  accounts: readonly { name: string; balance: number }[];
  /** The reserve against sector guidance, only with months. */
  band: 'healthy' | 'watch' | 'critical' | null;
  /** Set when the card needs a person. */
  flag: string | null;
  /** Action hint for Phil's header sentence or empty-state guidance. */
  todo: string | null;
  /** Balance date, YYYY-MM-DD. */
  asOf: string | null;
}

const BLANK = {
  figure: null,
  note: null,
  detail: null,
  missing: null,
  series: [],
  axis: [],
  accounts: [],
  band: null,
  flag: null,
  todo: null,
  asOf: null,
} as const;

const usd = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;
const toBalance = (value: unknown): number =>
  typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')
    ? Number(value)
    : Number.NaN;

function isRestrictedFund(fund: RunwayFaceInput['funds'][number]): boolean {
  const type = String(fund?.type ?? '').toLowerCase();
  if (type === 'temporarily' || type === 'permanently') return true;
  return type.includes('restricted') && type !== 'unrestricted';
}

function recurringFreqFactor(frequency: string | null | undefined): number {
  const norm = (frequency ?? 'monthly').trim().toLowerCase();
  if (norm === 'weekly') return 52 / 12;
  if (norm === 'biweekly' || norm === 'bi-weekly') return 26 / 12;
  if (norm === 'semimonthly' || norm === 'semi-monthly') return 2;
  if (norm === 'quarterly') return 1 / 3;
  if (norm === 'semiannually' || norm === 'semi-annually') return 1 / 6;
  if (norm === 'annually' || norm === 'annual' || norm === 'yearly') return 1 / 12;
  return 1;
}

function recurringMonthlyDollars(rows: readonly RecurringExpenseRow[] | undefined): number {
  if (!rows || rows.length === 0) return 0;
  let total = 0;
  for (const row of rows) {
    const status = (row.status ?? 'active').trim().toLowerCase();
    if (status !== 'active') continue;
    const cents = Number(row.amount) || 0;
    if (cents > 0) total += (cents / 100) * recurringFreqFactor(row.frequency);
  }
  return total;
}

function plannedMonthlyBurn(input: RunwayFaceInput): number {
  const pb = input.programBudgets;
  if (pb) {
    const lineSum = (pb.lines ?? []).reduce(
      (sum, line) => sum + (Number(line.plannedAmount ?? line.planned_amount ?? line.planned) || 0),
      0,
    );
    const rowSum = (pb.rows ?? []).reduce((sum, row) => sum + (Number(row.planned) || 0), 0);
    const totalPlanned = Number(pb.totalPlanned) || 0;
    const activeTotal = Number(pb.activeBudget?.totalAmount ?? pb.activeBudget?.total_amount) || 0;
    const annual = Math.max(lineSum, totalPlanned, rowSum, activeTotal);
    if (annual > 0) return annual / 12;
  }
  const snapshotExpenses = Number(input.reportedSnapshots?.[0]?.totalExpenses) || 0;
  return snapshotExpenses > 0 ? snapshotExpenses / 12 : 0;
}

/** Hand-entered and linked cash accounts, as the cash total counts them, largest first. */
function accountRows({ manual, linked }: RunwayFaceInput['accounts']): RunwayFace['accounts'] {
  return [
    ...manual
      .filter((row) => row.is_active !== false && !row.plaid_account_id)
      .map((row) => ({ name: row.name, balance: toBalance(row.balance) })),
    ...linked
      .filter((row) => row.type === 'depository' && row.is_hidden !== true)
      .map((row) => ({
        name: typeof row.name === 'string' && row.name ? row.name : 'Linked account',
        balance: toBalance(row.balance_current),
      })),
  ]
    .filter((row) => Number.isFinite(row.balance))
    .sort((a, b) => b.balance - a.balance);
}

function setAsideSentence(amount: number, funds: number): string {
  if (amount <= 0) return 'Nothing is set aside for a purpose.';
  if (funds === 0) return `${usd(amount)} more is set aside for a purpose.`;
  return `${usd(amount)} more is set aside in ${funds} ${funds === 1 ? 'fund' : 'funds'}.`;
}

function cashCheckpoints(
  free: number,
  accounts: RunwayFace['accounts'],
): { series: readonly number[]; axis: readonly string[] } {
  const positive = accounts.filter((a) => a.balance > 0);
  if (positive.length >= 2) {
    let running = 0;
    const steps = [...positive].reverse().map((acc) => {
      running += acc.balance;
      return Math.min(Math.round(free), Math.round(running));
    });
    steps[steps.length - 1] = Math.round(free);
    return { series: steps, axis: ['Accounts', 'Available'] };
  }
  const rounded = Math.round(free);
  return { series: [rounded, rounded], axis: ['Balance', 'Today'] };
}

export function buildRunwayFace(input: RunwayFaceInput, size: FaceSize): RunwayFace {
  const { cash } = input;
  if (input.readFailures.cash) {
    return { ...BLANK, state: 'error', line: 'Cash balances could not be loaded.' };
  }
  if (input.readiness.state !== 'ready') {
    const failed = input.readiness.state === 'error';
    const line = failed ? 'Some finance records could not be loaded.' : 'Loading cash balances.';
    return { ...BLANK, state: failed ? 'error' : 'loading', line };
  }
  if (cash.cashIssue) {
    return {
      ...BLANK,
      state: 'ready',
      line: 'Your cash accounts cannot be added up yet.',
      note: cash.cashIssue,
      flag: 'Review accounts',
      todo: 'Review your cash accounts',
    };
  }

  const restrictedList = input.funds.filter(isRestrictedFund);
  const restrictedCount = restrictedList.length;
  const fundsSetAside = restrictedList.reduce(
    (sum, fund) => sum + Math.max(0, Number(fund?.balance) || 0),
    0,
  );

  const bankBalance = cash.cashKnown ? Math.max(0, Number(cash.bankBalance) || 0) : 0;
  const bankSetAside = cash.cashKnown
    ? Math.max(0, bankBalance - (cash.unrestricted ?? bankBalance))
    : 0;
  const setAside = bankBalance > 0 ? bankSetAside : fundsSetAside;

  const avgBurn = cash.provenanceCounts?.avgMonthlyBurn ?? 0;
  const rawLedgerBurn = avgBurn > 0 ? avgBurn : input.monthlyBurn;
  const inKind = deriveInKindTotals(input.transactions, input.donations);
  const hasExpenseTxns =
    rawLedgerBurn > 0 || input.transactions.some((t) => t?.transaction_type === 'expense');
  const ledgerCalc = deriveDaysCashOnHand({
    cashAndEquivalents: bankBalance,
    donorRestrictedCash: bankSetAside,
    totalExpenses: rawLedgerBurn * 12,
    nonCashExpenses: inKind.nonCashExpenses,
  });
  const trust = daysCashIsTrustworthy({
    hasExpenseHistory: hasExpenseTxns,
    nonCashRevenue: inKind.nonCashRevenue,
    nonCashExpenses: inKind.nonCashExpenses,
  });
  const inKindHalfPicture = inKind.nonCashRevenue > 0 && inKind.nonCashExpenses === 0;
  const cashLedgerBurn = rawLedgerBurn > 0 ? ledgerCalc.monthlyBurn : 0;
  const recurringBurn = recurringMonthlyDollars(input.recurringExpenses?.rows);
  const budgetBurn = plannedMonthlyBurn(input);
  const effectiveBurn =
    cashLedgerBurn > 0 ? cashLedgerBurn : recurringBurn > 0 ? recurringBurn : budgetBurn;

  const free = cash.cashKnown ? ledgerCalc.availableToOperate : 0;
  const effectiveSetAside = Math.max(setAside, fundsSetAside);
  const allAccounts = accountRows(input.accounts);
  const visibleAccounts = size === 'large' ? allAccounts : [];
  const asOf = cashBalanceDate(cash.cashAsOf);

  // Case D: zero cash, zero restricted funds, zero recurring expenses, zero budgets.
  if (free <= 0 && effectiveSetAside <= 0 && effectiveBurn <= 0) {
    return {
      ...BLANK,
      state: 'empty',
      line: 'No cash balance is recorded yet, so runway cannot be counted.',
      todo: 'Record a cash balance in Funds',
    };
  }

  // Case C: unrestricted cash is $0 while restricted funds or planned burn carry the record.
  if (free <= 0) {
    if (effectiveSetAside > 0) {
      const countText = `${restrictedCount} ${restrictedCount === 1 ? 'fund' : 'funds'}`;
      const acrossText =
        restrictedCount > 0
          ? `Across ${restrictedCount} restricted ${restrictedCount === 1 ? 'fund' : 'funds'}`
          : 'Restricted cash balance';
      const line =
        effectiveBurn > 0
          ? restrictedCount > 0
            ? `${usd(effectiveBurn)}/mo planned pace · ${countText}`
            : `${usd(effectiveBurn)}/mo planned pace`
          : acrossText;
      const step = effectiveBurn > 0 ? effectiveBurn : effectiveSetAside / 12;
      const series = Array.from({ length: 12 }, (_, i) =>
        Math.max(0, Math.round(effectiveSetAside - i * step)),
      );
      return {
        ...BLANK,
        state: 'ready',
        figure: { value: Math.round(effectiveSetAside), unit: 'usd', label: 'in restricted funds' },
        line,
        series,
        axis: ['M1', 'M6', 'M12'],
        accounts: visibleAccounts,
        asOf,
      };
    }
    const series = Array.from({ length: 12 }, (_, i) => Math.round((i + 1) * effectiveBurn));
    return {
      ...BLANK,
      state: 'ready',
      figure: { value: Math.round(effectiveBurn), unit: 'usd', label: '/ mo planned' },
      line: `${usd(effectiveBurn * 12)} annual operating plan`,
      series,
      axis: ['M1', 'M6', 'M12'],
      accounts: visibleAccounts,
      asOf,
    };
  }

  const canCountMonths =
    effectiveBurn > 0 && !inKindHalfPicture && (rawLedgerBurn === 0 || trust.trustworthy);

  // Case A: free cash > 0 and effectiveBurn > 0.
  if (canCountMonths) {
    const runwayCalc = deriveDaysCashOnHand({
      cashAndEquivalents: free,
      donorRestrictedCash: 0,
      totalExpenses: effectiveBurn * 12,
      nonCashExpenses: 0,
    });
    const months = Math.round((free / effectiveBurn) * 10) / 10;
    const band = runwayCalc.band !== 'unknown' ? runwayCalc.band : null;
    const series = Array.from({ length: 12 }, (_, i) =>
      Math.max(0, Math.round(free - i * effectiveBurn)),
    );
    return {
      ...BLANK,
      state: 'ready',
      figure: { value: months, unit: 'months' },
      line: `${usd(free)} free to spend · ${usd(effectiveBurn)}/mo pace`,
      detail: size === '1x1' ? null : setAsideSentence(setAside, restrictedCount),
      series,
      axis: ['Today', '6 mo', '12 mo'],
      accounts: visibleAccounts,
      band,
      flag: band === 'critical' ? 'Below the 90 day floor' : null,
      asOf,
    };
  }

  // Case B: free cash > 0, no countable cash burn yet.
  const checkpoints = cashCheckpoints(free, allAccounts);
  const note = inKindHalfPicture
    ? 'Donated goods are recorded as income without matching expense.'
    : null;
  const todo = inKindHalfPicture
    ? 'Code the in-kind expense'
    : rawLedgerBurn > 0
      ? 'Record your cash spending'
      : 'Record your spending';
  return {
    ...BLANK,
    state: 'ready',
    figure: { value: Math.round(free), unit: 'usd', label: 'free to spend' },
    line:
      setAside > 0 ? `${usd(setAside)} set aside in restricted funds` : 'Operating cash balance',
    note,
    series: checkpoints.series,
    axis: checkpoints.axis,
    accounts: visibleAccounts,
    todo,
    asOf,
  };
}
