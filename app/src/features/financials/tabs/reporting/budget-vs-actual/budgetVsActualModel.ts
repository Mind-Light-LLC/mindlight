import type { BoardPackTxn } from '../../../utils/boardMoneyPackModel';
import { utcDateOnly } from '@lib/orgLocalDate';

/**
 * Budget vs Actual, the pure half (T402, second template). The organization's
 * ONE active budget, its line items, and the expense transactions recorded in
 * the budget's period, read into one row per program plus a row for money
 * planned or spent outside any program. Nothing is fetched here and nothing
 * is rounded away: a program with a plan and no spending shows its plan, a
 * program with spending and no plan shows a zero plan, and spending coded to
 * no program is its own row rather than a silent omission.
 */
export interface BudgetRecord {
  id: string;
  name: string;
  status: string;
  fiscalYear: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  totalAmount: number;
}
export interface BudgetLine {
  id: string;
  programId: string | null;
  category: string | null;
  plannedAmount: number;
}
export interface ProgramName {
  id: string;
  name: string;
}
export interface BudgetPeriod {
  /** Calendar days, YYYY-MM-DD, inclusive. */
  start: string;
  end: string;
  label: string;
  /** How the period was decided; stated on the paper. */
  basis: 'budget-dates' | 'fiscal-year' | 'calendar-year';
}
export interface BudgetVsActualRow {
  key: string;
  label: string;
  kind: 'program' | 'unassigned';
  planned: number;
  actual: number;
  /** planned minus actual; negative means over plan. */
  variance: number;
  /** actual over planned as a fraction; null when nothing was planned. */
  used: number | null;
  transactions: number;
}
export interface BudgetVsActual {
  period: BudgetPeriod;
  rows: BudgetVsActualRow[];
  totalPlanned: number;
  totalActual: number;
  totalVariance: number;
  /** The budget record's own total, which may differ from the sum of its lines. */
  budgetTotal: number;
  transactionsInPeriod: number;
  issues: string[];
}

export const UNASSIGNED_KEY = 'unassigned';
const EXPENSE_TYPES = new Set(['expense', 'payroll', 'bill']);

const toNumber = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const day = (date: Date): string => utcDateOnly(date);
const isDay = (value: string | null): value is string => /^\d{4}-\d{2}-\d{2}/.test(value ?? '');

/**
 * The period the budget covers: its own dates when it has both, else the
 * fiscal year it names (starting in the organization's fiscal month), else
 * the calendar year of `now`, said so.
 */
export function budgetPeriod(
  budget: BudgetRecord,
  fiscalYearStartMonth = 1,
  now: Date = new Date(),
): BudgetPeriod {
  if (
    isDay(budget.periodStart) &&
    isDay(budget.periodEnd) &&
    budget.periodStart <= budget.periodEnd
  )
    return {
      start: budget.periodStart.slice(0, 10),
      end: budget.periodEnd.slice(0, 10),
      label: `${budget.periodStart.slice(0, 10)} to ${budget.periodEnd.slice(0, 10)}`,
      basis: 'budget-dates',
    };
  const month =
    Number.isInteger(fiscalYearStartMonth) &&
    fiscalYearStartMonth >= 1 &&
    fiscalYearStartMonth <= 12
      ? fiscalYearStartMonth
      : 1;
  if (budget.fiscalYear && Number.isInteger(budget.fiscalYear)) {
    const startYear = month === 1 ? budget.fiscalYear : budget.fiscalYear - 1;
    const start = new Date(Date.UTC(startYear, month - 1, 1));
    const end = new Date(Date.UTC(startYear + 1, month - 1, 0));
    return {
      start: day(start),
      end: day(end),
      label: `Fiscal year ${budget.fiscalYear}`,
      basis: 'fiscal-year',
    };
  }
  const year = now.getUTCFullYear();
  return {
    start: `${year}-01-01`,
    end: `${year}-12-31`,
    label: `Calendar year ${year}`,
    basis: 'calendar-year',
  };
}

export function buildBudgetVsActual(input: {
  budget: BudgetRecord;
  lines: readonly BudgetLine[];
  programs: readonly ProgramName[];
  transactions: readonly BoardPackTxn[];
  fiscalYearStartMonth?: number;
  now?: Date;
}): BudgetVsActual {
  const period = budgetPeriod(input.budget, input.fiscalYearStartMonth, input.now);
  const names = new Map(input.programs.map((p) => [p.id, p.name.trim() || `Program ${p.id}`]));
  const rows = new Map<string, BudgetVsActualRow>();
  const row = (key: string): BudgetVsActualRow => {
    const found = rows.get(key);
    if (found) return found;
    const created: BudgetVsActualRow = {
      key,
      label:
        key === UNASSIGNED_KEY
          ? 'Not coded to a program'
          : (names.get(key) ?? `Program ${key} (not on the programs list)`),
      kind: key === UNASSIGNED_KEY ? 'unassigned' : 'program',
      planned: 0,
      actual: 0,
      variance: 0,
      used: null,
      transactions: 0,
    };
    rows.set(key, created);
    return created;
  };
  for (const program of input.programs) row(program.id);
  for (const line of input.lines)
    row(line.programId || UNASSIGNED_KEY).planned += toNumber(line.plannedAmount);

  let transactionsInPeriod = 0;
  let uncodedCount = 0;
  for (const txn of input.transactions) {
    const type = String(txn.transaction_type ?? 'expense');
    if (!EXPENSE_TYPES.has(type)) continue;
    const when = txn.transaction_date ? String(txn.transaction_date).slice(0, 10) : '';
    if (!isDay(when) || when < period.start || when > period.end) continue;
    transactionsInPeriod += 1;
    const key = txn.program_id ? String(txn.program_id) : UNASSIGNED_KEY;
    if (key === UNASSIGNED_KEY) uncodedCount += 1;
    const target = row(key);
    target.actual += Math.abs(toNumber(txn.amount));
    target.transactions += 1;
  }

  const ordered = [...rows.values()]
    .filter((r) => r.kind === 'program' || r.planned || r.actual)
    .map((r) => ({
      ...r,
      variance: r.planned - r.actual,
      used: r.planned > 0 ? r.actual / r.planned : null,
    }))
    .sort((a, b) =>
      a.kind !== b.kind
        ? a.kind === 'program'
          ? -1
          : 1
        : b.planned - a.planned || a.label.localeCompare(b.label),
    );
  const totalPlanned = ordered.reduce((sum, r) => sum + r.planned, 0);
  const totalActual = ordered.reduce((sum, r) => sum + r.actual, 0);
  const budgetTotal = toNumber(input.budget.totalAmount);

  const issues: string[] = [];
  if (period.basis === 'calendar-year')
    issues.push(
      `The budget "${input.budget.name}" has no period or fiscal year, so this report uses ${period.label}.`,
    );
  if (!input.lines.length)
    issues.push('The active budget has no line items; every plan reads as zero.');
  if (budgetTotal && Math.abs(budgetTotal - totalPlanned) > 0.005)
    issues.push(
      `The budget total (${budgetTotal.toFixed(2)}) differs from the sum of its lines (${totalPlanned.toFixed(2)}).`,
    );
  if (uncodedCount)
    issues.push(
      `${uncodedCount} expense${uncodedCount === 1 ? '' : 's'} in the period ${uncodedCount === 1 ? 'is' : 'are'} not coded to a program and sit${uncodedCount === 1 ? 's' : ''} on their own row.`,
    );
  const unlisted = ordered.filter((r) => r.kind === 'program' && !names.has(r.key)).length;
  if (unlisted)
    issues.push(
      `${unlisted} program${unlisted === 1 ? '' : 's'} on the budget or the ledger ${unlisted === 1 ? 'is' : 'are'} not on the programs list.`,
    );
  if (!transactionsInPeriod)
    issues.push(`No expense transactions are recorded for ${period.label}.`);

  return {
    period,
    rows: ordered,
    totalPlanned,
    totalActual,
    totalVariance: totalPlanned - totalActual,
    budgetTotal,
    transactionsInPeriod,
    issues,
  };
}
