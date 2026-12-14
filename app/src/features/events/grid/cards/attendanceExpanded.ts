/**
 * Expanded `action-queue` model for the `attendance` card.
 * Lists event guests for door check-in, persists check-in mutations via `eventsApi`,
 * mints door scanner links with confirmation, and gates mutations with `useCanManageEvent`.
 */
import { useMemo, useState } from 'react';
import { eventsApi } from '@api';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import * as W from '@features/widgets';
import { useCanManageEvent } from '../../useCanManageEvent';
import { nextEventOf, type EventsPageEvent } from '../data/eventsPageData';
import { useEventsPageData } from '../data/EventsPageDataProvider';
import { ATTENDANCE_RSVPS_MISSING, attendanceFace } from './attendanceFace';
import { SUMMARY_LINE, countText, dayLabel } from './faceModel';
import { useEventsCardDoors } from './primaryCards';

type FilterId = 'all' | 'awaiting' | 'checked_in';

interface RawRsvpRow {
  id?: string;
  event_id?: string;
  status?: string | null;
  guest_name?: string | null;
  guest_email?: string | null;
  profiles?: { full_name?: string | null } | null;
  paddle_number?: string | number | null;
  table_number?: string | number | null;
}

function latestPastEvent(events: readonly EventsPageEvent[], now: Date): EventsPageEvent | null {
  return (
    events
      .filter((e) => new Date(e.event_date).getTime() < now.getTime())
      .sort((a, b) => new Date(b.event_date).getTime() - new Date(a.event_date).getTime())[0] ??
    null
  );
}

export function useAttendanceExpandedModel(ctx: W.ExpandedStencilContext): W.ActionQueueModel {
  const data = useEventsPageData();
  const doors = useEventsCardDoors();
  const ws = useWorkspaceData();
  const now = useMemo(() => doors.now ?? new Date(), [doors.now]);
  const [filter, setFilter] = useState<FilterId>('all');
  const [statusOverrides, setStatusOverrides] = useState<
    Record<string, 'checked_in' | 'committed'>
  >({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const summary = ctx.visibility === 'summary';
  const read = data.reads.workspace;
  const face = useMemo(() => attendanceFace(data, 'wide', now), [data, now]);
  const activeEvent = useMemo(
    () => nextEventOf(data.events, now) ?? latestPastEvent(data.events, now),
    [data.events, now],
  );
  const canManage = useCanManageEvent(
    activeEvent ? { nonprofit_id: data.nonprofitId || null } : null,
  );

  const rawRsvps = useMemo<RawRsvpRow[]>(() => {
    if (!activeEvent) return [];
    const fromWs = Array.isArray(ws.rsvps) ? (ws.rsvps as RawRsvpRow[]) : [];
    const matched = fromWs.filter((r) => r.event_id === activeEvent.id && r.status !== 'cancelled');
    if (matched.length > 0) return matched;
    if (!data.rsvps) return [];
    return data.rsvps
      .filter((r) => r.eventId === activeEvent.id && r.status !== 'cancelled')
      .map((r, index) => ({
        id: `${activeEvent.id}-rsvp-${index + 1}`,
        event_id: r.eventId,
        status: r.status ?? 'committed',
      }));
  }, [activeEvent, data.rsvps, ws.rsvps]);

  const roster = useMemo(() => {
    return rawRsvps.map((row, index) => {
      const id = row.id ?? `${activeEvent?.id ?? 'evt'}-${index + 1}`;
      const baseStatus = row.status === 'checked_in' ? 'checked_in' : 'committed';
      const status = statusOverrides[id] ?? baseStatus;
      const name =
        row.guest_name?.trim() || row.profiles?.full_name?.trim() || `Guest ${index + 1}`;
      const detailParts = [
        row.guest_email?.trim() || '',
        row.table_number ? `Table ${row.table_number}` : '',
        row.paddle_number ? `Paddle ${row.paddle_number}` : '',
      ].filter(Boolean);
      return {
        id,
        name,
        secondary: detailParts.join(' · ') || 'RSVP on file',
        status,
        paddle: row.paddle_number ? `#${row.paddle_number}` : '',
      };
    });
  }, [activeEvent?.id, rawRsvps, statusOverrides]);

  const checkedInCount = roster.filter((r) => r.status === 'checked_in').length;
  const awaitingCount = Math.max(0, roster.length - checkedInCount);
  const ratePct = roster.length > 0 ? Math.round((checkedInCount / roster.length) * 100) : 0;

  const visibleRoster = useMemo(() => {
    if (filter === 'checked_in') return roster.filter((r) => r.status === 'checked_in');
    if (filter === 'awaiting') return roster.filter((r) => r.status !== 'checked_in');
    return roster;
  }, [filter, roster]);

  const rows: W.ActionQueueModel['rows'] = useMemo(() => {
    if (!activeEvent || data.rsvps === null) return [];
    if (summary) {
      return [
        {
          id: 'summary-checked-in',
          primary: 'Checked in at door',
          secondary: SUMMARY_LINE,
          chip: 'Checked in',
          amount: countText(checkedInCount),
          actions: [],
        },
        {
          id: 'summary-awaiting',
          primary: 'Awaiting arrival',
          secondary: SUMMARY_LINE,
          chip: 'Awaiting',
          amount: countText(awaitingCount),
          actions: [],
        },
      ];
    }
    return visibleRoster.slice(0, 25).map((guest) => {
      const isCheckedIn = guest.status === 'checked_in';
      const guestActions: W.ExpandedAction[] = canManage
        ? isCheckedIn
          ? [
              { id: 'done', label: 'Checked in', tone: 'done', disabled: true },
              { id: 'undo-check-in', label: 'Undo', tone: 'quiet' },
            ]
          : [{ id: 'check-in', label: 'Check in', tone: 'primary' }]
        : [
            {
              id: 'status',
              label: isCheckedIn ? 'Checked in' : 'Awaiting',
              tone: 'quiet',
              disabled: true,
            },
          ];
      return {
        id: guest.id,
        primary: W.clampStencilText(guest.name, 'rowTitle'),
        secondary: W.clampStencilText(guest.secondary, 'calloutNote'),
        chip: isCheckedIn ? 'Checked in' : 'Awaiting',
        amount: guest.paddle || (isCheckedIn ? 'In' : 'Wait'),
        actions: guestActions,
      };
    });
  }, [activeEvent, awaitingCount, canManage, checkedInCount, data.rsvps, summary, visibleRoster]);

  const kpis: W.ExpandedMetric[] = [
    { label: 'Checked in', value: `${countText(checkedInCount)} / ${countText(roster.length)}` },
    { label: 'Awaiting', value: countText(awaitingCount) },
    { label: 'Arrival rate', value: `${ratePct}%` },
  ];

  const headerActions: W.ExpandedAction[] =
    summary || !activeEvent
      ? []
      : [
          ...(canManage
            ? [
                {
                  id: 'mint-door-link',
                  label: 'Door scanner link',
                  tone: 'outline' as const,
                  confirm: {
                    prompt: `Create a shareable door check-in link for ${activeEvent.title}?`,
                    confirmLabel: 'Create link',
                  },
                },
              ]
            : []),
          { id: 'open-stage', label: 'Stage screen', tone: 'quiet' as const },
        ];

  const missingRsvps = face.state === 'ready' && face.headline === ATTENDANCE_RSVPS_MISSING;

  return {
    headline: `${countText(checkedInCount)} of ${countText(roster.length)}`,
    statusPill: statusMessage
      ? W.clampStencilText(statusMessage, 'chip')
      : activeEvent
        ? W.clampStencilText(dayLabel(new Date(activeEvent.event_date)), 'chip')
        : 'No event',
    loading: read.state === 'loading',
    error:
      read.state === 'failed'
        ? (read.error ?? 'Could not load your events.')
        : missingRsvps
          ? ATTENDANCE_RSVPS_MISSING
          : undefined,
    zeroLine: activeEvent
      ? `No guests on the ${filter === 'all' ? '' : `${filter.replace('_', ' ')} `}list for this event yet.`
      : 'No events on record to check guests in for.',
    lens: summary
      ? undefined
      : {
          activeId: filter,
          chips: [
            { id: 'all', label: `All (${roster.length})` },
            { id: 'awaiting', label: `Awaiting (${awaitingCount})` },
            { id: 'checked_in', label: `In (${checkedInCount})` },
          ],
        },
    headerActions,
    kpis,
    rows,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'awaiting' || chipId === 'checked_in')
        ) {
          setFilter(chipId);
        }
      },
      onAction: async ({ actionId, itemId }) => {
        if (actionId === 'check-in' && itemId && canManage) {
          setStatusOverrides((prev) => ({ ...prev, [itemId]: 'checked_in' }));
          await eventsApi.updateWhere(
            'event_rsvps',
            { id: itemId },
            { status: 'checked_in', checked_in_at: new Date().toISOString() },
          );
          ctx.onDataMutated?.(['attendance', 'next']);
          return;
        }
        if (actionId === 'undo-check-in' && itemId && canManage) {
          setStatusOverrides((prev) => ({ ...prev, [itemId]: 'committed' }));
          await eventsApi.updateWhere(
            'event_rsvps',
            { id: itemId },
            { status: 'committed', checked_in_at: null },
          );
          ctx.onDataMutated?.(['attendance', 'next']);
          return;
        }
        if (actionId === 'mint-door-link' && activeEvent && canManage) {
          const res = await eventsApi.createCheckinLink(activeEvent.id, 'Door scanner');
          setStatusMessage(res?.error ? 'Link failed' : 'Door link ready');
          return;
        }
        if (actionId === 'open-stage' && activeEvent) {
          if (typeof window !== 'undefined') {
            window.open(`/events/${activeEvent.id}/stage`, '_blank', 'noopener,noreferrer');
          }
          return;
        }
        if (actionId === 'open-event' && activeEvent && doors.onSelectEvent) {
          ctx.collapse();
          doors.onSelectEvent(activeEvent.id);
        }
      },
    },
  };
}
