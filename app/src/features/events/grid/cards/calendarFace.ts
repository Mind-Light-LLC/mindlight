/**
 * Calendar (`calendar`): the month the Events tabs open on, with its events and the grant
 * deadlines the Calendar tab already reads. Finance obligations stay in the pop-up. When the
 * grant read has not come back or has failed, the face shows events alone and says so: it
 * never reports a month as free of deadlines it could not read. Pure.
 */
import type { CalendarModel, StencilView } from '@features/widgets';
import {
  buildOrganizationCalendarEntries,
  formatMonthLong,
  resolveInitialCalendarMonth,
  type CalendarDateEntry,
} from '../../tabs/calendar/calendarModel';
import type { EventsPageData } from '../data/eventsPageData';
import {
  dayLabel,
  plural,
  readNotReady,
  type FaceFigure,
  type FaceModel,
  type FaceSize,
} from './faceModel';

export const GRANTS_LOADING = 'Loading grant deadlines.';
export const GRANTS_FAILED = 'Grant deadlines could not be loaded.';

export interface CalendarRow {
  id: string;
  day: number;
  title: string;
  kind: 'event' | 'grant';
  /** "Events" or "Grants": the workspace the date comes from. */
  source: string;
  /** Set on an event, so the row can open it. */
  eventId: string | null;
}

export interface CalendarReady {
  /** "December". */
  month: string;
  year: number;
  /** Dates on the face this month, with the month as its unit. */
  figure: FaceFigure;
  /** Wide and up: the month's dates, soonest first. */
  rows: CalendarRow[];
  /** Dates the face does not list. The card opens the full calendar. */
  hiddenCount: number;
  /** Every day of the month that carries a date, for the month grid. */
  markedDays: { day: number; kind: 'event' | 'grant' }[];
  /** Null once grant deadlines are on the face. Otherwise why they are not. */
  grantNote: string | null;
}

export type CalendarFace = FaceModel<CalendarReady>;

export type CalendarFaceInput = Pick<EventsPageData, 'events' | 'calendar' | 'reads'>;

/** How many dates each size lists. 1x1 shows the count alone. */
const ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 3, tall: 5, large: 5 };

const NOTES = { loading: GRANTS_LOADING, failed: GRANTS_FAILED, ready: null };

function rowOf(entry: CalendarDateEntry): CalendarRow {
  const kind = entry.kind === 'grant' ? 'grant' : 'event';
  const { id, day, title, sourceLabel: source } = entry;
  return { id, day, title, kind, source, eventId: entry.eventId ?? null };
}

/** The Calendar face: how many dates the month holds, then the dates as it grows. */
export function calendarFace(
  input: CalendarFaceInput,
  size: FaceSize,
  now: Date = new Date(),
): CalendarFace {
  const notReady = readNotReady(input.reads.workspace, 'Could not load your events.');
  if (notReady) return notReady;

  const opened = resolveInitialCalendarMonth(input.events, now);
  const [year, monthIndex] = [opened.getFullYear(), opened.getMonth()];
  const month = formatMonthLong(monthIndex);
  const grants = input.reads.grantDates.state;
  const entries = buildOrganizationCalendarEntries({
    events: input.events,
    grantApplications: grants === 'ready' ? (input.calendar.grantApplications ?? []) : [],
    grantMilestones: grants === 'ready' ? (input.calendar.grantMilestones ?? []) : [],
  }).filter((entry) => entry.year === year && entry.month === monthIndex);

  if (entries.length === 0 && grants === 'ready') {
    return { state: 'empty', sentence: `No events or grant deadlines in ${month}.` };
  }
  const all = entries.map(rowOf);
  const rows = all.slice(0, ROWS[size]);
  return {
    state: 'ready',
    month,
    year,
    figure: { value: all.length, unit: `${plural(all.length, 'date', 'dates')} in ${month}` },
    rows,
    hiddenCount: ROWS[size] === 0 ? 0 : all.length - rows.length,
    markedDays: all.map(({ day, kind }) => ({ day, kind })),
    grantNote: NOTES[grants],
  };
}

function isoDateKey(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildWeekStrip(now: Date, counts: ReadonlyMap<string, number>): CalendarModel['week'] {
  return Array.from({ length: 7 }, (_, offset) => {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const date = isoDateKey(at);
    return {
      date,
      weekday: at.toLocaleDateString('en-US', { weekday: 'short' }),
      day: at.getDate(),
      count: counts.get(date) ?? 0,
      ...(offset === 0 ? { today: true } : {}),
    };
  });
}

function formatWhenLabel(dateKey: string, now: Date): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const startOfNow = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = Math.round((target.getTime() - startOfNow) / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  return dayLabel(target);
}

/** Maps Events + ready Grant dates onto `CalendarModel` with a 7-day strip and summary privacy. */
export function calendarStencilModel(
  face: CalendarFace,
  input: CalendarFaceInput,
  view: StencilView,
  now: Date = new Date(),
): CalendarModel {
  const grants = input.reads.grantDates.state;
  const allEntries =
    input.reads.workspace.state === 'ready'
      ? buildOrganizationCalendarEntries({
          events: input.events,
          grantApplications: grants === 'ready' ? (input.calendar.grantApplications ?? []) : [],
          grantMilestones: grants === 'ready' ? (input.calendar.grantMilestones ?? []) : [],
        })
      : [];
  const counts = new Map<string, number>();
  for (const entry of allEntries) {
    counts.set(entry.dateKey, (counts.get(entry.dateKey) ?? 0) + 1);
  }
  const week = buildWeekStrip(now, counts);
  const zeroLine =
    grants === 'loading'
      ? GRANTS_LOADING
      : grants === 'failed'
        ? GRANTS_FAILED
        : face.state === 'ready'
          ? `No events or grant deadlines in ${face.month}.`
          : face.state === 'empty'
            ? face.sentence
            : 'Could not load your events.';
  const action = { label: 'Open calendar' };

  if (face.state !== 'ready' || view.visibility === 'summary') {
    return { week, entries: [], zeroLine, action };
  }

  const opened = resolveInitialCalendarMonth(input.events, now);
  const todayKey = isoDateKey(now);
  const upcoming = allEntries.filter((entry) => entry.dateKey >= todayKey);
  const monthEntries = allEntries.filter(
    (entry) => entry.year === opened.getFullYear() && entry.month === opened.getMonth(),
  );
  const sourceEntries = upcoming.length > 0 ? upcoming : monthEntries;

  return {
    week,
    entries: sourceEntries.map((entry) => ({
      id: entry.id,
      title: entry.title,
      detail: entry.sourceLabel,
      date: entry.dateKey,
      when: formatWhenLabel(entry.dateKey, now),
    })),
    zeroLine,
    action,
  };
}
