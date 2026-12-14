/**
 * Expanded `creator-studio` model for the `next` ("Next event") card.
 * Lets organizers review upcoming events or seed a new event preset before opening
 * the governed EventCreator modal. Summary visibility hides titles and venues.
 */
import { useMemo, useState } from 'react';
import * as W from '@features/widgets';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { ADMISSION_OPTIONS, EVENT_KINDS } from '../../event-creator/composer/eventPresets';
import {
  computeDaysUntilEvent,
  formatEventDateParts,
  resolveEventHeroImage,
  resolveEventLocationLabel,
} from '../../utils/eventDisplayUtils';
import {
  goingCount,
  nextEventOf,
  seatsOf,
  soldCount,
  type EventsPageEvent,
} from '../data/eventsPageData';
import { useEventsPageData } from '../data/EventsPageDataProvider';
import { SUMMARY_LINE, countText, dayLabel, plural } from './faceModel';
import { useEventsCardDoors } from './primaryCards';

const KIND_CHIPS = EVENT_KINDS.slice(0, 5);

function upcomingEventsOf(events: readonly EventsPageEvent[], now: Date): EventsPageEvent[] {
  const cutoff = now.getTime();
  return [...events]
    .filter((event) => new Date(event.event_date).getTime() >= cutoff)
    .sort((a, b) => new Date(a.event_date).getTime() - new Date(b.event_date).getTime());
}

export function useNextExpandedModel(ctx: W.ExpandedStencilContext): W.CreatorStudioModel {
  const data = useEventsPageData();
  const doors = useEventsCardDoors();
  const now = useMemo(() => doors.now ?? new Date(), [doors.now]);
  const upcoming = useMemo(() => upcomingEventsOf(data.events, now), [data.events, now]);
  const firstEvent = useMemo(() => nextEventOf(data.events, now), [data.events, now]);

  const [selectedKindId, setSelectedKindId] = useState<string>(KIND_CHIPS[0]?.id ?? 'gala');
  const [admissionId, setAdmissionId] = useState<string>(KIND_CHIPS[0]?.defaultEventType ?? 'paid');
  const [selectedEventId, setSelectedEventId] = useState<string>(
    () => ctx.initialFilter?.item ?? firstEvent?.id ?? 'new',
  );

  const summary = ctx.visibility === 'summary';
  const read = data.reads.workspace;
  const activeKind = KIND_CHIPS.find((k) => k.id === selectedKindId) ?? KIND_CHIPS[0];
  const activeAdmission =
    ADMISSION_OPTIONS.find((a) => a.id === admissionId) ?? ADMISSION_OPTIONS[0];
  const activeEvent =
    selectedEventId === 'new'
      ? null
      : (upcoming.find((ev) => ev.id === selectedEventId) ?? firstEvent);

  const daysUntil = firstEvent ? computeDaysUntilEvent(firstEvent.event_date, now) : null;
  const headline =
    daysUntil === null
      ? `${countText(upcoming.length)} upcoming`
      : daysUntil === 0
        ? 'Today'
        : `${countText(daysUntil)}d away`;
  const statusPill = firstEvent
    ? W.clampStencilText(dayLabel(new Date(firstEvent.event_date)), 'chip')
    : 'No upcoming';

  const eventOptions: W.ExpandedChip[] = summary
    ? [{ id: 'summary', label: `${countText(upcoming.length)} upcoming` }]
    : [
        ...upcoming.slice(0, 3).map((ev, idx) => ({
          id: ev.id,
          label: W.clampStencilText(ev.title || `Event ${idx + 1}`, 'chip'),
        })),
        { id: 'new', label: 'New draft' },
      ];

  const fields: W.CreatorStudioModel['fields'] = summary
    ? [
        {
          id: 'scope',
          label: 'Schedule',
          options: eventOptions,
          activeId: 'summary',
        },
      ]
    : [
        {
          id: 'focus',
          label: 'Event',
          options: eventOptions,
          activeId: activeEvent ? activeEvent.id : 'new',
        },
        {
          id: 'kind',
          label: 'Event kind',
          options: KIND_CHIPS.map((k) => ({
            id: k.id,
            label: W.clampStencilText(k.label, 'chip'),
          })),
          activeId: activeKind.id,
        },
        {
          id: 'admission',
          label: 'Admission',
          options: ADMISSION_OPTIONS.map((a) => ({
            id: a.id,
            label: W.clampStencilText(a.label, 'chip'),
          })),
          activeId: activeAdmission.id,
        },
      ];

  const preview: W.CreatorStudioModel['preview'] = (() => {
    if (summary) {
      const seats = firstEvent ? seatsOf(firstEvent) : null;
      const going = firstEvent && data.rsvps ? goingCount(firstEvent.id, data.rsvps) : null;
      return {
        tag: 'EVENTS SUMMARY',
        title: `${countText(upcoming.length)} upcoming ${plural(upcoming.length, 'event', 'events')}`,
        subtitle: SUMMARY_LINE,
        facts: [
          { label: 'Next event', value: headline },
          { label: 'Seats', value: seats ? countText(seats) : 'Open' },
          { label: 'RSVPs', value: going !== null ? countText(going) : 'Unavailable' },
        ],
      };
    }
    if (activeEvent) {
      const seats = seatsOf(activeEvent);
      const going = data.rsvps ? goingCount(activeEvent.id, data.rsvps) : null;
      const sold = data.tickets ? soldCount(activeEvent.id, data.tickets) : null;
      const when = formatEventDateParts(activeEvent.event_date);
      const location = resolveEventLocationLabel(activeEvent);
      return {
        tag: W.clampStencilText(dayLabel(new Date(activeEvent.event_date)), 'eyebrow'),
        title: W.clampStencilText(activeEvent.title, 'rowTitle'),
        subtitle: W.clampStencilText(`${when.time} · ${location}`, 'calloutNote'),
        imageUrl: resolveEventHeroImage(activeEvent) ?? undefined,
        facts: [
          {
            label: 'RSVPs',
            value:
              going === null
                ? 'Unavailable'
                : seats
                  ? `${countText(going)} of ${countText(seats)}`
                  : countText(going),
          },
          {
            label: 'Tickets',
            value: sold === null ? 'Unavailable' : `${countText(sold)} sold`,
          },
          {
            label: 'Capacity',
            value: seats ? `${countText(seats)} seats` : 'Open',
          },
        ],
      };
    }
    return {
      tag: W.clampStencilText(activeKind.label, 'eyebrow'),
      title: W.clampStencilText(activeKind.suggestedTitle, 'rowTitle'),
      subtitle: W.clampStencilText(activeKind.suggestedDescription, 'calloutNote'),
      imageUrl: activeKind.cover,
      facts: [
        { label: 'Format', value: activeKind.label },
        { label: 'Admission', value: activeAdmission.label },
        { label: 'Theme', value: activeKind.theme },
      ],
    };
  })();

  const actions: W.ExpandedAction[] = summary
    ? [{ id: 'open-calendar', label: 'Open calendar', tone: 'outline' }]
    : [
        { id: 'create-event', label: 'Create event', tone: 'primary' },
        ...(activeEvent && doors.onSelectEvent
          ? [{ id: 'open-event', label: 'Manage event', tone: 'outline' as const }]
          : []),
        { id: 'open-calendar', label: 'View calendar', tone: 'quiet' },
      ];

  return {
    headline,
    statusPill,
    loading: read.state === 'loading',
    error: read.state === 'failed' ? (read.error ?? 'Could not load your events.') : undefined,
    zeroLine: 'No upcoming events scheduled yet. Start a draft to plan your next gathering.',
    fields,
    preview,
    actions,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'focus') setSelectedEventId(chipId);
        if (groupId === 'kind') {
          setSelectedKindId(chipId);
          const matched = KIND_CHIPS.find((k) => k.id === chipId);
          if (matched) setAdmissionId(matched.defaultEventType);
          setSelectedEventId('new');
        }
        if (groupId === 'admission') {
          setAdmissionId(chipId);
          setSelectedEventId('new');
        }
      },
      onAction: ({ actionId }) => {
        if (actionId === 'create-event') {
          ctx.collapse();
          if (doors.onCreateEvent) {
            doors.onCreateEvent();
          } else {
            dispatchDashboardTabNavigation('events:overview', 'Create event');
          }
          return;
        }
        if (actionId === 'open-event' && activeEvent && doors.onSelectEvent) {
          ctx.collapse();
          doors.onSelectEvent(activeEvent.id);
          return;
        }
        if (actionId === 'open-calendar') {
          ctx.open('calendar');
        }
      },
    },
  };
}
