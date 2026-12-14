/**
 * Bills to pay (`bills`): the bills still owed, placed by their recorded due date only,
 * with a fallback to active recurring bill schedules when no vendor invoices are owed.
 * A bill with no due date is never given one: it stays off the week and the face says
 * how many there are. Amounts are each invoice's own minor units in its own currency,
 * counted by the rule the Vendors body sums with (`summarizeApprovalMoney`) and added
 * only within one currency. Up next (the reporting cell) orders its stack by `nextDue`.
 */
import type { FaceState, FinanceCardData } from '../../financeCardData';
import type { InvoiceRecord } from '../../../tabs/spending/VendorsInvoicesSection/types';

export interface RecurringBillScheduleLike {
  id?: string;
  name?: string | null;
  /** Stored in integer cents on `public.recurring_expenses`. */
  amount?: number | null;
  frequency?: string | null;
  due_day?: number | null;
  category?: string | null;
  status?: string | null;
  next_due?: string | null;
}

export type BillsFaceInput = Pick<FinanceCardData, 'invoices'> & {
  recurringExpenses?: readonly RecurringBillScheduleLike[];
};

/** One of the seven days the face draws, today first. */
export interface BillDay {
  /** YYYY-MM-DD, on the reader's calendar. */
  date: string;
  /** The day of the week, one letter. */
  initial: string;
  today: boolean;
  /** Bills due that day. */
  count: number;
  /** Against the busiest of the seven days, 0 to 1. */
  share: number;
}

export interface BillsFace {
  state: FaceState;
  /** Bills still owed. Null until the bills are read. */
  count: number | null;
  /** Due this week: money in the bills' currency, or a count of bills when it cannot be added up. */
  figure: { value: number; currency: string | null; unit: string } | null;
  /** Today and the six days after it. */
  days: readonly BillDay[];
  /** The nearest recorded due date of a bill still owed, past due included. Null when none is dated. */
  nextDue: string | null;
  line: string;
  /** What the figure or the week leaves out, in one plain sentence. */
  note: string | null;
  /** Set when a bill needs a person: past due, or waiting for an approval. */
  flag: string | null;
}

/** Statuses of a bill still owed, as the Vendors body moves them. Paid and rejected are not. */
const OWED = new Set(['draft', 'pending', 'approved', 'scheduled']);
const INACTIVE_RECURRING = new Set(['paused', 'cancelled', 'canceled', 'inactive', 'archived']);
const INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const NONE = { count: null, figure: null, days: [], nextDue: null, note: null, flag: null };

type Dated = { bill: InvoiceRecord; due: string };

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);
const bills = (n: number): string => `${n} ${plural(n, 'bill', 'bills')}`;
const dayAt = (asOf: Date, offset: number): Date =>
  new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate() + offset);
const isoOf = (day: Date): string =>
  [day.getFullYear(), day.getMonth() + 1, day.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

function monthlyFactor(frequency: string | null | undefined): number {
  switch (frequency) {
    case 'weekly':
      return 52 / 12;
    case 'biweekly':
      return 26 / 12;
    case 'semimonthly':
      return 2;
    case 'quarterly':
      return 1 / 3;
    case 'annually':
      return 1 / 12;
    default:
      return 1;
  }
}

function nextRecurringDueIso(row: RecurringBillScheduleLike, asOf: Date): string | null {
  const dueDay = Number(row.due_day);
  if (Number.isInteger(dueDay) && dueDay >= 1 && dueDay <= 31) {
    const today = dayAt(asOf, 0);
    const daysThisMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const candidateThisMonth = new Date(
      today.getFullYear(),
      today.getMonth(),
      Math.min(dueDay, daysThisMonth),
    );
    if (candidateThisMonth >= today) return isoOf(candidateThisMonth);
    const daysNextMonth = new Date(today.getFullYear(), today.getMonth() + 2, 0).getDate();
    return isoOf(
      new Date(today.getFullYear(), today.getMonth() + 1, Math.min(dueDay, daysNextMonth)),
    );
  }
  const raw = String(row.next_due ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

function buildRecurringBillsFallback(
  schedules: readonly RecurringBillScheduleLike[],
  asOf: Date,
): BillsFace | null {
  const active = schedules.filter((row) => {
    const status = String(row.status ?? 'active').toLowerCase();
    return (
      !INACTIVE_RECURRING.has(status) &&
      row.category !== 'payroll' &&
      (Number(row.amount) || 0) > 0
    );
  });
  if (active.length === 0) return null;

  const monthlyCents = active.reduce(
    (sum, row) => sum + (Number(row.amount) || 0) * monthlyFactor(row.frequency),
    0,
  );
  const dated = active
    .flatMap((row) => {
      const due = nextRecurringDueIso(row, asOf);
      return due ? [{ cents: Number(row.amount) || 0, due }] : [];
    })
    .sort((a, b) => a.due.localeCompare(b.due));

  const today = isoOf(dayAt(asOf, 0));
  const rawDays = Array.from({ length: 7 }, (_, offset) => {
    const day = dayAt(asOf, offset);
    const date = isoOf(day);
    const matching = dated.filter((item) => item.due === date);
    const sum = matching.reduce((acc, item) => acc + item.cents, 0);
    return { date, initial: INITIALS[day.getDay()] ?? 'S', today: offset === 0, count: matching.length, sum };
  });
  const top = Math.max(0, ...rawDays.map((d) => d.sum));
  const days: BillDay[] = rawDays.map(({ date, initial, today: isToday, count, sum }) => ({
    date,
    initial,
    today: isToday,
    count,
    share: top > 0 ? sum / top : 0,
  }));

  const nearestDue = dated[0]?.due ?? null;
  const dueToday = dated.filter((item) => item.due === today).length;
  return {
    state: 'ready',
    count: active.length,
    figure: {
      value: Math.round(monthlyCents / 100),
      currency: 'USD',
      unit: '/ mo',
    },
    days,
    nextDue: nearestDue,
    line: nearestDue
      ? `${active.length} recurring ${plural(active.length, 'schedule', 'schedules')} · next due ${dueLabel(nearestDue)}`
      : `${active.length} recurring ${plural(active.length, 'schedule', 'schedules')}`,
    note: null,
    flag: dueToday > 0 ? `${dueToday} due today` : null,
  };
}

/** The due date the bill records, or null. Never worked out from terms or the invoice date. */
function dueOf(bill: InvoiceRecord): string | null {
  const raw = String(bill.due_date ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

/** "November 20" (default) or "Nov 20", for a YYYY-MM-DD date. */
export function dueLabel(date: string, month: 'long' | 'short' = 'long'): string {
  const [year, m, day] = date.split('-').map(Number);
  return new Date(year, m - 1, day).toLocaleDateString('en-US', { month, day: 'numeric' });
}

/** Minor units the bill records, or null when its amount or currency is missing. */
function minorUnits(bill: InvoiceRecord): number | null {
  const { amount, currency } = bill;
  const counted = typeof amount === 'number' && Number.isSafeInteger(amount) && amount > 0;
  return counted && /^[A-Z]{3}$/.test(currency ?? '') ? amount : null;
}

/** This week's money in one currency, or a count of bills with the reason there is no sum. */
function weekFigure(week: readonly InvoiceRecord[]): Pick<BillsFace, 'figure' | 'note'> {
  const totals = new Map<string, number>();
  let left = 0;
  for (const bill of week) {
    const minor = minorUnits(bill);
    if (minor === null || !bill.currency) left += 1;
    else totals.set(bill.currency, (totals.get(bill.currency) ?? 0) + minor);
  }
  if (totals.size === 1) {
    const [[currency, minor]] = [...totals];
    const note =
      left > 0 ? `${left} of them ${plural(left, 'has', 'have')} no amount recorded.` : null;
    return { figure: { value: minor / 100, currency, unit: '' }, note };
  }
  const unit = plural(week.length, 'bill', 'bills');
  const note =
    totals.size > 1
      ? 'They are in more than one currency, so they are not added up.'
      : 'No amount is recorded on them, so there is no total.';
  return { figure: { value: week.length, currency: null, unit }, note };
}

/** Seven days from today, each sized by money due when there is one currency, else by bills. */
function daysOf(asOf: Date, week: readonly Dated[], currency: string | null): BillDay[] {
  const weight = ({ bill }: Dated): number =>
    currency === null ? 1 : bill.currency === currency ? (minorUnits(bill) ?? 0) : 0;
  const days = Array.from({ length: 7 }, (_, offset) => {
    const day = dayAt(asOf, offset);
    const due = week.filter((item) => item.due === isoOf(day));
    const sum = due.reduce((total, item) => total + weight(item), 0);
    return { day, count: due.length, sum };
  });
  const top = Math.max(0, ...days.map(({ sum }) => sum));
  return days.map(({ day, count, sum }, offset) => ({
    date: isoOf(day),
    initial: INITIALS[day.getDay()],
    today: offset === 0,
    count,
    share: top > 0 ? sum / top : 0,
  }));
}

/** The sentence when nothing falls in the week: the next date, or that none is recorded. */
function quietWeek(owed: number, dated: readonly Dated[], last: string): string {
  if (dated.length === 0) {
    return owed === 1
      ? 'The one bill to pay has no due date recorded.'
      : `None of the ${owed} bills to pay has a due date recorded.`;
  }
  const ahead = dated.map(({ due }) => due).find((due) => due > last);
  return ahead
    ? `Nothing is due this week. The next bill is due ${dueLabel(ahead)}.`
    : 'Nothing is due this week.';
}

export function buildBillsFace(input: BillsFaceInput, asOf: Date = new Date()): BillsFace {
  const { status, rows } = input.invoices;
  if (status === 'error')
    return { ...NONE, state: 'error', line: 'Your bills could not be loaded.' };
  if (status !== 'ready') return { ...NONE, state: 'loading', line: 'Loading your bills.' };
  const owed = rows.filter((bill) => OWED.has(bill.status));
  if (owed.length === 0) {
    if (rows.length === 0 && input.recurringExpenses && input.recurringExpenses.length > 0) {
      const recurringFace = buildRecurringBillsFallback(input.recurringExpenses, asOf);
      if (recurringFace) return recurringFace;
    }
    const line =
      rows.length > 0 ? 'Every recorded bill is paid or closed.' : 'No bills are recorded yet.';
    return { ...NONE, state: 'empty', line };
  }
  const today = isoOf(dayAt(asOf, 0));
  const last = isoOf(dayAt(asOf, 6));
  const dated = owed
    .flatMap((bill): Dated[] => {
      const due = dueOf(bill);
      return due ? [{ bill, due }] : [];
    })
    .sort((a, b) => a.due.localeCompare(b.due));
  const week = dated.filter(({ due }) => due >= today && due <= last);
  const pastDue = dated.filter(({ due }) => due < today).length;
  const pending = owed.filter((bill) => bill.status === 'pending').length;
  const undated = owed.length - dated.length;
  const undatedNote =
    undated > 0 && dated.length > 0
      ? `${bills(undated)} ${plural(undated, 'has', 'have')} no due date recorded.`
      : null;
  const flag =
    pastDue > 0 ? `${pastDue} past due` : pending > 0 ? `${pending} waiting for approval` : null;
  const shared = {
    state: 'ready' as const,
    count: owed.length,
    nextDue: dated[0]?.due ?? null,
    flag,
  };
  if (week.length === 0) {
    const line = quietWeek(owed.length, dated, last);
    return { ...shared, figure: null, days: daysOf(asOf, [], null), line, note: undatedNote };
  }
  const { figure, note } = weekFigure(week.map(({ bill }) => bill));
  return {
    ...shared,
    figure,
    days: daysOf(asOf, week, figure?.currency ?? null),
    line: figure?.currency ? `due this week across ${bills(week.length)}` : 'due this week',
    note: note ?? undatedNote,
  };
}
