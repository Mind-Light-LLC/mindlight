/**
 * Program budgets (`budgets`, 1x1 to 2x2, tall by default; Programs borrows it as
 * `finances.budgets`): leads with the planned dollar total scaled by the page's time
 * period (`month` -> `/ 12`, `quarter` -> `/ 4`, `year` -> `1x`), a concise one-line
 * subtitle, and visual meter bars per program without multi-sentence apology prose.
 */
import type { FaceSize, FaceState, FinanceCardData } from '../../financeCardData';
import { buildBudgetVsActual } from '../../../tabs/reporting/budget-vs-actual/budgetVsActualModel';
import type { BudgetPeriod } from '../../../tabs/reporting/budget-vs-actual/budgetVsActualModel';
import type { ActiveBudgetRead } from './budgetsRead';

type Field = 'readiness' | 'readFailures' | 'transactions' | 'nonprofit' | 'period';
export type BudgetsFaceInput = Pick<FinanceCardData, Field> & {
  budget: Pick<ActiveBudgetRead, 'status' | 'value'>;
};

export type BudgetUnit = 'planned' | 'planned / qtr' | 'planned / mo';

export interface BudgetRow {
  key: string;
  name: string;
  planned: number;
  spent: number;
  /** Spent over planned: 1 is the whole plan. */
  used: number;
  over: boolean;
}

export interface BudgetsFace {
  state: FaceState;
  totalPlanned: number | null;
  totalSpent: number | null;
  unit: BudgetUnit;
  onBudget: number | null;
  withPlan: number | null;
  line: string;
  period: string | null;
  /** How far through the period today is, 0 to 1, while the period runs. */
  pace: number | null;
  rows: readonly BudgetRow[];
  hidden: number;
  flag: string | null;
  notes: readonly string[];
}

/** Rows each size has room for under its figure (max 3 on wide/tall, 4 on large). */
const ROOM: Record<FaceSize, number> = { '1x1': 0, wide: 3, tall: 3, large: 4 };
const DAY_MS = 86_400_000;
const UNREAD = {
  totalPlanned: null,
  totalSpent: null,
  unit: 'planned' as BudgetUnit,
  onBudget: null,
  withPlan: null,
  period: null,
  pace: null,
};
const NOTHING = { ...UNREAD, rows: [], hidden: 0, flag: null, notes: [] };

const dayOf = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);

function dayName(iso: string, withYear: boolean): string {
  const options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', timeZone: 'UTC' };
  if (withYear) options.year = 'numeric';
  return new Date(dayOf(iso)).toLocaleDateString('en-US', options);
}

function periodScale(period: FinanceCardData['period']): { scale: number; unit: BudgetUnit } {
  if (period === 'month') return { scale: 1 / 12, unit: 'planned / mo' };
  if (period === 'quarter') return { scale: 1 / 4, unit: 'planned / qtr' };
  return { scale: 1, unit: 'planned' };
}

/** Concise period label without multi-sentence apology prose. */
function periodLabel({ basis, label, start, end }: BudgetPeriod): string {
  if (basis === 'budget-dates') {
    return `${dayName(start, start.slice(0, 4) !== end.slice(0, 4))} to ${dayName(end, true)}`;
  }
  return label;
}

/** Where today falls in the active budget period, 0 to 1, or null outside it. */
function timingPace(period: BudgetPeriod, now: Date): number | null {
  if (period.basis === 'calendar-year') return null;
  const [start, end] = [dayOf(period.start), dayOf(period.end)];
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  if (today < start || today > end) return null;
  return (today - start + DAY_MS) / (end - start + DAY_MS);
}

export function buildBudgetsFace(
  input: BudgetsFaceInput,
  size: FaceSize,
  now: Date = new Date(),
): BudgetsFace {
  const { budget, readiness } = input;
  const { scale, unit } = periodScale(input.period);
  if (budget.status === 'error' || input.readFailures.transactions || readiness.state === 'error') {
    return { ...NOTHING, unit, state: 'error', line: 'Program budgets could not be loaded.' };
  }
  if (budget.status === 'loading' || readiness.state === 'loading' || !budget.value) {
    return { ...NOTHING, unit, state: 'loading', line: 'Loading program budgets.' };
  }
  const { budget: record, lines, programs } = budget.value;
  if (!record) {
    const line = 'No budget is planned yet, so spending has no plan to be measured against.';
    return { ...NOTHING, unit, state: 'empty', line };
  }
  const report = buildBudgetVsActual({
    budget: record,
    lines,
    programs,
    transactions: input.transactions,
    fiscalYearStartMonth: Number(input.nonprofit?.fiscal_year_start_month),
    now,
  });
  const programRows = report.rows.filter((row) => row.kind === 'program' && row.planned > 0);
  if (programRows.length === 0) {
    const line = `No program has a planned amount in "${record.name}" yet.`;
    return { ...NOTHING, unit, state: 'empty', line };
  }
  const rawPlannedTotal = programRows.reduce((sum, row) => sum + row.planned, 0);
  const rawSpentTotal = programRows.reduce((sum, row) => sum + row.actual, 0);
  const planned: BudgetRow[] = programRows
    .map(({ key, label, planned: plan, actual }) => ({
      key,
      name: label,
      planned: Math.round(plan * scale),
      spent: Math.round(actual * scale),
      used: actual / plan,
      over: actual > plan,
    }))
    .sort((a, b) => b.used - a.used || b.planned - a.planned || a.name.localeCompare(b.name));

  const over = planned.filter((row) => row.over);
  const onBudget = planned.length - over.length;
  const withPlan = planned.length;
  const noun = withPlan === 1 ? 'program' : 'programs';
  const rows = planned.slice(0, ROOM[size]);
  return {
    state: 'ready',
    totalPlanned: Math.round(rawPlannedTotal * scale),
    totalSpent: Math.round(rawSpentTotal * scale),
    unit,
    onBudget,
    withPlan,
    line:
      rawSpentTotal === 0
        ? `${withPlan} ${noun} · $0 spent`
        : `${onBudget} of ${withPlan} ${noun} on pace`,
    period: periodLabel(report.period),
    pace: timingPace(report.period, now),
    rows,
    hidden: rows.length ? withPlan - rows.length : 0,
    flag:
      over.length > 1
        ? `${over.length} programs are over`
        : over[0]
          ? `${over[0].name} is over`
          : null,
    notes: [],
  };
}
