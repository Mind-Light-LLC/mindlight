/**
 * Expanded `graph-explorer` (stacked-bars) model for the `ticketing` card.
 * Plots paid seats vs remaining capacity by ticket tier (or across events), with gross
 * revenue callout, capacity metrics, and summary-tier redaction of titles and tier names.
 */
import { useMemo, useState } from 'react';
import * as W from '@features/widgets';
import { nextEventOf, seatsOf, soldCount, type EventsPageEvent } from '../data/eventsPageData';
import { useEventsPageData } from '../data/EventsPageDataProvider';
import { SUMMARY_LINE, countText, plural } from './faceModel';
import { useEventsCardDoors } from './primaryCards';
import { FREE_ADMISSION, SALES_MISSING, ticketingFace } from './ticketingFace';

const CHANNELS = ['Sold', 'Remaining'] as const;

function sortedEvents(events: readonly EventsPageEvent[], now: Date): EventsPageEvent[] {
  const cutoff = now.getTime();
  const upcoming = events
    .filter((e) => new Date(e.event_date).getTime() >= cutoff)
    .sort((a, b) => new Date(a.event_date).getTime() - new Date(b.event_date).getTime());
  return upcoming.length > 0 ? upcoming : [...events];
}

export function useTicketingExpandedModel(ctx: W.ExpandedStencilContext): W.GraphExplorerModel {
  const data = useEventsPageData();
  const doors = useEventsCardDoors();
  const now = useMemo(() => doors.now ?? new Date(), [doors.now]);
  const [lens, setLens] = useState<'tiers' | 'events'>('tiers');

  const summary = ctx.visibility === 'summary';
  const read = data.reads.workspace;
  const face = useMemo(() => ticketingFace(data, 'large', now), [data, now]);
  const activeEvent = useMemo(
    () => nextEventOf(data.events, now) ?? sortedEvents(data.events, now)[0] ?? null,
    [data.events, now],
  );
  const eventsList = useMemo(() => sortedEvents(data.events, now).slice(0, 6), [data.events, now]);

  const typesForEvent = useMemo(
    () =>
      activeEvent && data.ticketTypes?.eventId === activeEvent.id ? data.ticketTypes.types : [],
    [activeEvent, data.ticketTypes],
  );

  const totalSold = activeEvent && data.tickets ? soldCount(activeEvent.id, data.tickets) : 0;
  const totalSeats = activeEvent ? seatsOf(activeEvent) : null;
  const grossRevenue = useMemo(() => {
    if (!activeEvent || !data.tickets) return 0;
    if (typesForEvent.length > 0) {
      return typesForEvent.reduce((sum, tier) => {
        const tierSold = soldCount(activeEvent.id, data.tickets ?? [], tier.id);
        return sum + tierSold * tier.price;
      }, 0);
    }
    const basePrice = Number(activeEvent.ticket_price) > 0 ? Number(activeEvent.ticket_price) : 0;
    return totalSold * basePrice;
  }, [activeEvent, data.tickets, totalSold, typesForEvent]);

  const graph: W.ExpandedGraph | null = useMemo(() => {
    if (!activeEvent || read.state !== 'ready') return null;
    if (lens === 'tiers' && typesForEvent.length > 0) {
      const cols = typesForEvent.map((tier) => {
        const sold = data.tickets ? soldCount(activeEvent.id, data.tickets, tier.id) : 0;
        const remaining = tier.quantityTotal ? Math.max(0, tier.quantityTotal - sold) : 0;
        return [sold, remaining];
      });
      const ax = typesForEvent.map((tier, idx) =>
        W.clampStencilText(summary ? `Tier ${idx + 1}` : tier.name, 'chip'),
      );
      return {
        kind: 'bars',
        data: { cols, slots: Math.max(cols.length, 3), ax, channels: CHANNELS, totals: true },
        channels: CHANNELS,
      };
    }
    const cols = eventsList.map((ev) => {
      const sold = data.tickets ? soldCount(ev.id, data.tickets) : 0;
      const cap = seatsOf(ev);
      const remaining = cap ? Math.max(0, cap - sold) : 0;
      return [sold, remaining];
    });
    const ax = eventsList.map((ev, idx) =>
      W.clampStencilText(summary ? `Event ${idx + 1}` : ev.title, 'chip'),
    );
    return {
      kind: 'bars',
      data: { cols, slots: Math.max(cols.length, 3), ax, channels: CHANNELS, totals: true },
      channels: CHANNELS,
    };
  }, [activeEvent, data.tickets, eventsList, lens, read.state, summary, typesForEvent]);

  const isFree = face.state === 'ready' && face.headline === FREE_ADMISSION;
  const salesMissing = face.state === 'ready' && face.headline === SALES_MISSING;
  const calloutValue = salesMissing
    ? 'Unavailable'
    : isFree
      ? 'Free'
      : grossRevenue > 0
        ? W.compactSlotMoney(grossRevenue, 'header')
        : `${countText(totalSold)} sold`;

  const calloutNote = (() => {
    if (face.state !== 'ready') return 'Add an upcoming event to open ticket tiers.';
    if (summary) return W.clampStencilText(`${face.headline}. ${SUMMARY_LINE}`, 'calloutNote');
    return W.clampStencilText(`${face.eventTitle} · ${face.line}`, 'calloutNote');
  })();

  const metrics: W.ExpandedMetric[] = activeEvent
    ? [
        {
          label: 'Tickets sold',
          value: data.tickets === null ? 'Unavailable' : countText(totalSold),
        },
        {
          label: 'Capacity',
          value: totalSeats ? `${countText(totalSeats)} seats` : 'Open',
        },
        {
          label: 'Tiers',
          value: `${countText(typesForEvent.length || 1)} ${plural(typesForEvent.length || 1, 'tier', 'tiers')}`,
        },
      ]
    : [];

  const headerActions: W.ExpandedAction[] = summary
    ? []
    : [
        ...(activeEvent && doors.onSelectEvent
          ? [{ id: 'manage-tickets', label: 'Manage event', tone: 'primary' as const }]
          : []),
        { id: 'open-next', label: 'Next event', tone: 'quiet' },
      ];

  return {
    headline: data.tickets === null ? 'Sales unavailable' : `${countText(totalSold)} sold`,
    statusPill:
      face.state === 'ready'
        ? W.clampStencilText(face.salesNote ?? (isFree ? 'Free' : 'On sale'), 'chip')
        : 'No event',
    loading: read.state === 'loading',
    error: read.state === 'failed' ? (read.error ?? 'Could not load your events.') : undefined,
    zeroLine: 'No upcoming event to sell tickets for.',
    lens: {
      activeId: lens,
      chips: [
        { id: 'tiers', label: 'By tier' },
        { id: 'events', label: 'By event' },
      ],
    },
    headerActions,
    graph,
    callout: {
      eyebrow: 'TICKET SALES',
      value: calloutValue,
      note: calloutNote,
    },
    metrics,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens' && (chipId === 'tiers' || chipId === 'events')) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => {
        if (actionId === 'manage-tickets' && activeEvent && doors.onSelectEvent) {
          ctx.collapse();
          doors.onSelectEvent(activeEvent.id);
        }
        if (actionId === 'open-next') {
          ctx.open('next');
        }
      },
    },
  };
}
