/**
 * "This week" (`week`, 2x1 to 4x1). Pure. Built from `HomePageData.week`, which collects
 * unpaid bills, open grant deadlines, open pledge installments, upcoming events and open
 * tasks given to the viewer across today and the six days after it.
 */
import { isoDay, type HomeDatedItem, type HomeDatedKind } from '../../data/homeWeek';
import type {
  FaceFigure,
  FaceModel,
  HomePageData,
  HomePageReads,
} from '../../data/HomePageDataProvider';

export interface WeekDayCount {
  day: string;
  weekday: string;
  dayNumber: number;
  count: number;
  isToday: boolean;
}

export interface WeekRow {
  id: string;
  title: string;
  kind: HomeDatedKind;
  kindLabel: string;
  day: string;
  whenLabel: string;
  amountLabel: string | null;
  meta: string;
}

export interface WeekDayGroup {
  day: string;
  heading: string;
  items: WeekRow[];
}

export interface WeekReady {
  figure: FaceFigure;
  line: string;
  needsPerson: boolean;
  days: WeekDayCount[];
  rows: WeekRow[];
  allRows: WeekRow[];
  hiddenCount: number;
  byDay: WeekDayGroup[];
  note: string;
}

export type WeekFace = FaceModel<WeekReady>;
export type WeekInput = Pick<HomePageData, 'week' | 'reads'>;
type WeekSourceKey = Extract<
  keyof HomePageReads,
  'grants' | 'bills' | 'pledges' | 'events' | 'myTasks'
>;

const WEEK_READS: readonly WeekSourceKey[] = ['grants', 'bills', 'pledges', 'events', 'myTasks'];
const SOURCE_WORD: Record<WeekSourceKey, string> = {
  grants: 'grants',
  bills: 'bills',
  pledges: 'pledges',
  events: 'events',
  myTasks: 'your tasks',
};
const KIND_LABEL: Record<HomeDatedKind, string> = {
  grant: 'Grant',
  bill: 'Bill',
  pledge: 'Pledge',
  event: 'Event',
  task: 'Task',
};
const DAY_MS = 86_400_000;
const PAYROLL_NOTE = 'Payroll dates are not recorded yet.';

export const WEEK_EMPTY_TITLE = 'Nothing due this week';
export const WEEK_EMPTY_SENTENCE =
  'Grant deadlines, unpaid bills, pledge payments, events, and tasks given to you show up here.';

const localDate = (d: string): Date =>
  new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const utcMs = (d: string): number => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const daysBetween = (from: string, to: string): number =>
  Math.round((utcMs(to) - utcMs(from)) / DAY_MS);

function formatMoney(amount: number | null): string | null {
  if (amount === null || !Number.isFinite(amount)) return null;
  const digits = Math.round(amount * 100) % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount);
}

function whenWord(day: string, from: string): string {
  const diff = daysBetween(from, day);
  if (diff === 0) return 'Today';
  return diff === 1 ? 'Tomorrow' : localDate(day).toLocaleDateString('en-US', { weekday: 'short' });
}

function dayHeading(day: string, from: string): string {
  const opts = { weekday: 'long', month: 'short', day: 'numeric' } as const;
  const full = localDate(day).toLocaleDateString('en-US', opts);
  const diff = daysBetween(from, day);
  return diff === 0 ? `Today · ${full}` : diff === 1 ? `Tomorrow · ${full}` : full;
}

function buildDayStrip(from: string, items: readonly HomeDatedItem[]): WeekDayCount[] {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.day, (counts.get(item.day) ?? 0) + 1);
  const start = localDate(from);
  return Array.from({ length: 7 }, (_, offset) => {
    const at = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
    const day = isoDay(at);
    return {
      day,
      weekday: at.toLocaleDateString('en-US', { weekday: 'short' }),
      dayNumber: at.getDate(),
      count: counts.get(day) ?? 0,
      isToday: offset === 0,
    };
  });
}

function toWeekRow(item: HomeDatedItem, from: string): WeekRow {
  const whenLabel = whenWord(item.day, from);
  const kindLabel = KIND_LABEL[item.kind];
  const amountLabel = formatMoney(item.amount);
  const meta = amountLabel ? `${whenLabel} · ${amountLabel}` : `${whenLabel} · ${kindLabel}`;
  return { ...item, kindLabel, whenLabel, amountLabel, meta };
}

function groupByDay(rows: readonly WeekRow[], from: string): WeekDayGroup[] {
  const groups = new Map<string, WeekRow[]>();
  for (const row of rows) groups.set(row.day, [...(groups.get(row.day) ?? []), row]);
  return [...groups.entries()].map(([day, items]) => ({
    day,
    heading: dayHeading(day, from),
    items,
  }));
}

function notReady({ reads }: WeekInput): WeekFace | null {
  const failed = WEEK_READS.filter((key) => reads[key].state === 'failed');
  if (failed.length === 1) {
    return { state: 'failed', sentence: `Could not load ${SOURCE_WORD[failed[0]]} for this week.` };
  }
  if (failed.length > 1)
    return { state: 'failed', sentence: "Could not load all of this week's dates." };
  return WEEK_READS.some((key) => reads[key].state === 'loading') ? { state: 'loading' } : null;
}

/** The `week` face at a column span (2, 3 or 4). */
export function weekFace(input: WeekInput, colSpan = 2): WeekFace {
  const blocked = notReady(input);
  if (blocked) return blocked;
  const { from, items } = input.week;
  if (items.length === 0) return { state: 'empty', sentence: WEEK_EMPTY_SENTENCE };

  const allRows = items.map((item) => toWeekRow(item, from));
  const shown = allRows.slice(0, colSpan <= 1 ? 0 : colSpan >= 4 ? 3 : 2);
  const todayCount = items.filter((item) => item.day === from).length;
  const first = allRows[0];
  const line =
    todayCount === 1
      ? `1 due today · ${first.title}`
      : todayCount > 1
        ? `${todayCount} due today, starting with ${first.title}`
        : `Next due ${first.whenLabel.toLowerCase()} · ${first.title}`;

  return {
    state: 'ready',
    figure: { value: items.length, unit: 'due this week' },
    line,
    needsPerson: todayCount > 0,
    days: buildDayStrip(from, items),
    rows: shown,
    allRows,
    hiddenCount: allRows.length - shown.length,
    byDay: groupByDay(allRows, from),
    note: PAYROLL_NOTE,
  };
}
