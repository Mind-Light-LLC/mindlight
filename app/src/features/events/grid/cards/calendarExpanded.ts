/**
 * Expanded `calendar-matrix` model for the `calendar` card.
 * Combines Events, Grants, and Finances calendar dates into a 7-day interactive matrix
 * with category lens filtering, week stepping, and summary-tier privacy.
 */
import { useMemo, useState } from 'react';
import * as W from '@features/widgets';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import {
  buildOrganizationCalendarEntries,
  type CalendarCategory,
  type CalendarDateEntry,
} from '../../tabs/calendar/calendarModel';
import { useEventsPageData } from '../data/EventsPageDataProvider';
import { GRANTS_FAILED } from './calendarFace';
import { SUMMARY_LINE, countText, dayLabel, plural } from './faceModel';
import { useEventsCardDoors } from './primaryCards';

type LensId = 'all' | CalendarCategory;
type WindowId = 'this-week' | 'next-week' | 'later';

const DAY_MS = 86_400_000;

function parseAnchorDate(period: string | undefined, fallback: Date): Date {
  if (!period) return fallback;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(period.trim());
  if (!match) return fallback;
  const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

function isoDateKey(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function windowOffsetDays(windowId: WindowId): number {
  if (windowId === 'next-week') return 7;
  if (windowId === 'later') return 14;
  return 0;
}

function summaryTitleFor(entry: CalendarDateEntry): string {
  if (entry.kind === 'event') return 'Scheduled event';
  if (entry.kind === 'grant') return 'Grant deadline';
  return 'Finance date';
}

export function useCalendarExpandedModel(ctx: W.ExpandedStencilContext): W.CalendarMatrixModel {
  const data = useEventsPageData();
  const doors = useEventsCardDoors();
  const ws = useWorkspaceData();
  const now = useMemo(() => doors.now ?? new Date(), [doors.now]);
  const [lens, setLens] = useState<LensId>('all');
  const [windowId, setWindowId] = useState<WindowId>('this-week');

  const summary = ctx.visibility === 'summary';
  const read = data.reads.workspace;
  const grantsFailed = data.reads.grantDates.state === 'failed';
  const financeFailed = data.reads.financeDates.state === 'failed';

  const allEntries = useMemo(() => {
    const rsvps = Array.isArray(ws.rsvps) ? ws.rsvps : [];
    return buildOrganizationCalendarEntries({
      events: data.events,
      rsvps,
      grantApplications: data.calendar.grantApplications ?? [],
      grantMilestones: data.calendar.grantMilestones ?? [],
      fiscalPeriods: data.calendar.fiscalPeriods ?? [],
      recurringExpenses: data.calendar.recurringExpenses ?? [],
      vendorInvoices: data.calendar.vendorInvoices ?? [],
    });
  }, [data.calendar, data.events, ws.rsvps]);

  const filtered = useMemo(
    () => (lens === 'all' ? allEntries : allEntries.filter((entry) => entry.kind === lens)),
    [allEntries, lens],
  );

  const anchor = useMemo(() => {
    const requested = parseAnchorDate(ctx.initialFilter?.period, now);
    if (ctx.initialFilter?.period) return requested;
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const firstUpcoming = filtered.find(
      (e) => new Date(e.year, e.month, e.day).getTime() >= todayStart,
    );
    if (firstUpcoming) {
      return new Date(firstUpcoming.year, firstUpcoming.month, firstUpcoming.day);
    }
    return now;
  }, [ctx.initialFilter?.period, filtered, now]);

  const todayKey = isoDateKey(now);
  const startMs =
    new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate()).getTime() +
    windowOffsetDays(windowId) * DAY_MS;

  const entryById = useMemo(
    () => new Map<string, CalendarDateEntry>(filtered.map((entry) => [entry.id, entry])),
    [filtered],
  );

  const columns: W.CalendarMatrixModel['columns'] = useMemo(() => {
    return Array.from({ length: 7 }, (_, offset) => {
      const date = new Date(startMs + offset * DAY_MS);
      const key = isoDateKey(date);
      const dayEntries = filtered.filter((entry) => entry.dateKey === key);
      return {
        id: key,
        dayLabel: date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
        dateLabel: dayLabel(date),
        today: key === todayKey,
        events: dayEntries.map((entry) => ({
          id: entry.id,
          time: entry.monthShort,
          title: W.clampStencilText(summary ? summaryTitleFor(entry) : entry.title, 'rowTitle'),
          tag: W.clampStencilText(entry.sourceLabel, 'chip'),
          accent: entry.kind === 'event',
        })),
      };
    });
  }, [filtered, startMs, summary, todayKey]);

  const visibleCount = columns.reduce((sum, col) => sum + col.events.length, 0);
  const notes: string[] = [
    `${countText(visibleCount)} ${plural(visibleCount, 'date', 'dates')} in this 7-day window (${countText(filtered.length)} total on record).`,
  ];
  if (grantsFailed) notes.push(GRANTS_FAILED);
  if (financeFailed) notes.push('Finance dates could not be loaded.');
  if (summary) notes.push(SUMMARY_LINE);

  const headerActions: W.ExpandedAction[] = [
    ...(grantsFailed || financeFailed
      ? [{ id: 'retry', label: 'Retry dates', tone: 'outline' as const }]
      : []),
    ...(!summary && doors.onCreateEvent
      ? [{ id: 'create-event', label: 'New event', tone: 'primary' as const }]
      : []),
  ];

  return {
    headline: `${countText(filtered.length)} ${plural(filtered.length, 'date', 'dates')}`,
    statusPill: W.clampStencilText(dayLabel(new Date(startMs)), 'chip'),
    loading: read.state === 'loading',
    error: read.state === 'failed' ? (read.error ?? 'Could not load your events.') : undefined,
    zeroLine: 'No events, grant deadlines, or finance obligations in this 7-day window.',
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All' },
        { id: 'event', label: 'Events' },
        { id: 'grant', label: 'Grants' },
        { id: 'finance', label: 'Finances' },
      ],
    },
    views: {
      activeId: windowId,
      chips: [
        { id: 'this-week', label: '7 days' },
        { id: 'next-week', label: '+1 week' },
        { id: 'later', label: '+2 weeks' },
      ],
    },
    headerActions,
    columns,
    summary: W.clampStencilText(notes.join(' '), 'calloutNote'),
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'event' || chipId === 'grant' || chipId === 'finance')
        ) {
          setLens(chipId);
        }
        if (
          groupId === 'view' &&
          (chipId === 'this-week' || chipId === 'next-week' || chipId === 'later')
        ) {
          setWindowId(chipId);
        }
      },
      onSelectItem: (itemId) => {
        if (summary) return;
        const entry = entryById.get(itemId);
        if (entry?.eventId && doors.onSelectEvent) {
          ctx.collapse();
          doors.onSelectEvent(entry.eventId);
        }
      },
      onAction: ({ actionId }) => {
        if (actionId === 'retry') data.retry();
        if (actionId === 'create-event' && doors.onCreateEvent) {
          ctx.collapse();
          doors.onCreateEvent();
        }
      },
    },
  };
}
