/**
 * Pure models and blueprint-to-EvaluatedViewModel mapper for the
 * `pantry-food-distribution` (Food Distribution) workspace pack.
 */
import type { GanttLaneDatum } from '../../viewEvaluator';
import {
  buildGoalPaceModel,
  mapPantryCardModel,
  MAX_RUNWAY_ROWS_SHOWN,
  PANTRY_LANE_TONES,
  parseIsoUtc,
  slugifyPantryLabel,
} from './pantryCardMappers';

export { buildGoalPaceModel, mapPantryCardModel, MAX_RUNWAY_ROWS_SHOWN };

export interface PantryVisitRow {
  readonly visited_on: string;
}
export interface PairedBarDay {
  readonly date: string;
  readonly label: string;
  readonly value: number;
  readonly ghost: number;
  readonly ghostLabel: string;
}
export interface PairedBarsResult {
  readonly days: readonly PairedBarDay[];
  readonly currentTotal: number;
  readonly priorTotal: number;
  readonly scaleMax: number;
  readonly percentChange: number | null;
  readonly busiestLabel: string;
  readonly busiestSharePct: number;
  readonly headline: string;
  readonly sub: string;
}
export interface PantryInventoryRow {
  readonly item: string;
  readonly short_name?: string;
  readonly on_hand: number;
  readonly unit: string;
  readonly daily_use: number;
}
export interface RunwayRowItem {
  readonly item: string;
  readonly shortName: string;
  readonly onHandLabel: string;
  readonly lastsDays: number;
  readonly lastsLabel: string;
  readonly urgent: boolean;
  readonly reorderAriaLabel: string;
  readonly reorderPrompt: string;
}
export interface RunwayTableResult {
  readonly underWeekCount: number;
  readonly visibleRows: readonly RunwayRowItem[];
  readonly overflowCount: number;
  readonly moreNote: string | undefined;
  readonly headline: string;
}
export interface PantryShiftSlotRow {
  readonly role: string;
  readonly starts_at: string;
  readonly ends_at: string;
  readonly filled: boolean;
}
export interface SlotLanesResult {
  readonly lanes: readonly GanttLaneDatum[];
  readonly axis: readonly [string, string, string];
  readonly filledTotal: number;
  readonly capacityTotal: number;
  readonly openTotal: number;
  readonly headline: string;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const toIsoUtc = (d: Date): string =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
const addDays = (d: Date, days: number): Date => new Date(d.getTime() + days * 86_400_000);
const mondayOf = (d: Date): Date => addDays(d, d.getUTCDay() === 0 ? -6 : 1 - d.getUTCDay());
const fmtDay = (d: Date): string =>
  `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
const fmtMonthDay = (d: Date): string => `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;

function parseClockMinutes(clock: string): number {
  const m = clock.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!m) return 0;
  let h = Number(m[1]);
  const mer = m[3].toUpperCase();
  if (mer === 'AM' && h === 12) h = 0;
  if (mer === 'PM' && h !== 12) h += 12;
  return h * 60 + Number(m[2] ?? '0');
}

const fmtClockAxis = (mins: number): string => {
  const h24 = Math.floor(mins / 60) % 24;
  return `${h24 % 12 || 12} ${h24 >= 12 ? 'PM' : 'AM'}`;
};

const fmtClockRange = (startMin: number, endMin: number): string => {
  const sH = Math.floor(startMin / 60) % 24;
  const eH = Math.floor(endMin / 60) % 24;
  const sM = sH >= 12 ? 'PM' : 'AM';
  const eM = eH >= 12 ? 'PM' : 'AM';
  return sM === eM
    ? `${sH % 12 || 12} to ${eH % 12 || 12} ${eM}`
    : `${sH % 12 || 12} ${sM} to ${eH % 12 || 12} ${eM}`;
};

export function buildPairedBarsModel(
  visits: readonly PantryVisitRow[],
  todayIso: string,
): PairedBarsResult {
  const weekStart = mondayOf(parseIsoUtc(todayIso));
  const weekEnd = addDays(weekStart, 6);
  const prevStart = addDays(weekStart, -7);
  const prevEnd = addDays(weekStart, -1);
  const curByDate = new Map<string, number>();
  const prevByDate = new Map<string, number>();
  for (const v of visits) {
    const d = parseIsoUtc(v.visited_on);
    const key = toIsoUtc(d);
    if (d >= weekStart && d <= weekEnd) curByDate.set(key, (curByDate.get(key) ?? 0) + 1);
    else if (d >= prevStart && d <= prevEnd) prevByDate.set(key, (prevByDate.get(key) ?? 0) + 1);
  }
  const offsets = new Set<number>();
  for (const k of curByDate.keys())
    offsets.add(Math.round((parseIsoUtc(k).getTime() - weekStart.getTime()) / 86_400_000));
  for (const k of prevByDate.keys())
    offsets.add(Math.round((parseIsoUtc(k).getTime() - prevStart.getTime()) / 86_400_000));

  const days: PairedBarDay[] = [...offsets]
    .sort((a, b) => a - b)
    .map((offset) => {
      const curDate = addDays(weekStart, offset);
      const value = curByDate.get(toIsoUtc(curDate)) ?? 0;
      const ghost = prevByDate.get(toIsoUtc(addDays(prevStart, offset))) ?? 0;
      return {
        date: toIsoUtc(curDate),
        label: fmtDay(curDate),
        value,
        ghost,
        ghostLabel: `Week before: ${ghost}`,
      };
    });

  const currentTotal = days.reduce((s, d) => s + d.value, 0);
  const priorTotal = days.reduce((s, d) => s + d.ghost, 0);
  const scaleMax = days.reduce((s, d) => Math.max(s, d.value, d.ghost), 0);
  const percentChange =
    priorTotal > 0 ? Math.round((100 * (currentTotal - priorTotal)) / priorTotal) : null;
  const busiest = days.reduce<PairedBarDay | undefined>(
    (best, d) => (!best || d.value > best.value ? d : best),
    undefined,
  );
  const busiestSharePct =
    busiest && currentTotal > 0 ? Math.round((100 * busiest.value) / currentTotal) : 0;
  const wk = fmtMonthDay(weekStart);
  const priorText = priorTotal.toLocaleString('en-US');
  const sub =
    percentChange === null
      ? `Week of ${wk}. First week on record.`
      : percentChange > 0
        ? `Week of ${wk}. Up ${percentChange}% on the week before, when ${priorText} came.`
        : percentChange < 0
          ? `Week of ${wk}. Down ${Math.abs(percentChange)}% on the week before, when ${priorText} came.`
          : `Week of ${wk}. Level with the week before, when ${priorText} came.`;
  return {
    days,
    currentTotal,
    priorTotal,
    scaleMax,
    percentChange,
    busiestLabel: busiest?.label ?? '',
    busiestSharePct,
    headline: `${currentTotal.toLocaleString('en-US')} ${currentTotal === 1 ? 'household' : 'households'}`,
    sub,
  };
}

export function buildRunwayTableModel(items: readonly PantryInventoryRow[]): RunwayTableResult {
  const computed = items
    .filter((row) => row.daily_use > 0)
    .map((row) => {
      const lastsDays = Math.floor(row.on_hand / row.daily_use);
      const shortName = row.short_name?.trim() || row.item;
      const onHandLabel = `${row.on_hand} ${row.unit}`;
      const lastsLabel = `${lastsDays} ${lastsDays === 1 ? 'day' : 'days'}`;
      return {
        item: row.item,
        shortName,
        onHandLabel,
        lastsDays,
        lastsLabel,
        urgent: false,
        reorderAriaLabel: `Reorder ${shortName.toLowerCase()}`,
        reorderPrompt: `Draft a reorder for ${row.item}. ${onHandLabel} on hand, lasts ${lastsLabel}. Show me the draft before anything is sent.`,
      };
    })
    .sort((a, b) => a.lastsDays - b.lastsDays);

  const underWeek = computed.filter((r) => r.lastsDays < 7);
  const underTwoWeeks = computed.filter((r) => r.lastsDays < 14);
  const visibleRows = underTwoWeeks
    .slice(0, MAX_RUNWAY_ROWS_SHOWN)
    .map((r, idx) => ({ ...r, urgent: idx === 0 && r.lastsDays <= 2 }));
  const overflow = underTwoWeeks.slice(MAX_RUNWAY_ROWS_SHOWN);
  const moreNote =
    overflow.length > 0 && overflow.length <= 3
      ? `and ${overflow.length} more under two weeks: ${overflow.map((o) => o.shortName.toLowerCase()).join(', ')}.`
      : overflow.length > 3
        ? `and ${overflow.length} more under two weeks.`
        : undefined;
  return {
    underWeekCount: underWeek.length,
    visibleRows,
    overflowCount: overflow.length,
    moreNote,
    headline: `${underWeek.length} ${underWeek.length === 1 ? 'item' : 'items'} under a week`,
  };
}

export function buildSlotLanesModel(slots: readonly PantryShiftSlotRow[]): SlotLanesResult {
  const byRole = new Map<
    string,
    { startMin: number; endMin: number; filled: number; capacity: number }
  >();
  for (const s of slots) {
    const startMin = parseClockMinutes(s.starts_at);
    const endMin = parseClockMinutes(s.ends_at);
    const prev = byRole.get(s.role);
    if (!prev) byRole.set(s.role, { startMin, endMin, filled: s.filled ? 1 : 0, capacity: 1 });
    else {
      prev.startMin = Math.min(prev.startMin, startMin);
      prev.endMin = Math.max(prev.endMin, endMin);
      prev.filled += s.filled ? 1 : 0;
      prev.capacity += 1;
    }
  }
  const entries = [...byRole.entries()];
  const dayStart = entries.reduce((a, [, v]) => Math.min(a, v.startMin), Infinity);
  const dayEnd = entries.reduce((a, [, v]) => Math.max(a, v.endMin), -Infinity);
  const safeStart = Number.isFinite(dayStart) ? dayStart : 0;
  const safeEnd = Number.isFinite(dayEnd) ? dayEnd : 60;
  const span = Math.max(1, safeEnd - safeStart);

  const lanes: GanttLaneDatum[] = entries.map(([role, info], idx) => {
    const needs = Math.max(0, info.capacity - info.filled);
    const range = fmtClockRange(info.startMin, info.endMin);
    return {
      id: slugifyPantryLabel(role),
      label: role,
      sublabel: needs > 0 ? `${range}, needs ${needs}` : `${range}, full`,
      startPct: Number((((info.startMin - safeStart) / span) * 100).toFixed(2)),
      widthPct: Number((((info.endMin - info.startMin) / span) * 100).toFixed(2)),
      tone: PANTRY_LANE_TONES[idx % 4],
      amountLabel: `${info.filled} of ${info.capacity}`,
      warn: needs > 0,
    };
  });
  const filledTotal = entries.reduce((s, [, v]) => s + v.filled, 0);
  const capacityTotal = entries.reduce((s, [, v]) => s + v.capacity, 0);
  return {
    lanes,
    axis: [
      fmtClockAxis(safeStart),
      fmtClockAxis(Math.round((safeStart + safeEnd) / 2)),
      fmtClockAxis(safeEnd),
    ],
    filledTotal,
    capacityTotal,
    openTotal: Math.max(0, capacityTotal - filledTotal),
    headline: `${filledTotal} of ${capacityTotal} spots filled`,
  };
}
