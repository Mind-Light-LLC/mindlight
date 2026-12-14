/**
 * Shared presentational components for EventsView.
 *
 * Re-skinned to the workspace glass standard in the Events accent orange
 * (vermilion #F4703A) via the glass kit + tokens. The grouped sub-section
 * nav now lives in `EventsView` as grouped glass `GroupedTabNav`; the old
 * `SubsectionNav` here was retired with that switch so there is only one live
 * nav definition.
 */
import React from 'react';

import { EventInviteCard } from './components/EventInviteCard';
import type { EventDisplayRecord } from './utils/eventDisplayUtils';

export { FeaturedEventHero } from './components/FeaturedEventHero';

/** Events workspace accent (orange). Shared default for the presentational kit. */
/** Minimal event shape consumed by the shared events presentational components. */
export type EventSummary = EventDisplayRecord;

/** Minimal RSVP shape used to derive per-event counts. */
export interface EventRsvpSummary {
  event_id?: string | null;
  status?: string | null;
  profiles?: {
    full_name?: string | null;
    avatar_url?: string | null;
  } | null;
}

/** Minimal ticket shape used to derive per-event counts. */
export interface EventTicketSummary {
  event_id?: string | null;
  total_charged?: number | string | null;
}

// ── Event Card ───────────────────────────────────────────────────────
interface EventCardProps {
  event: EventSummary;
  rsvps?: EventRsvpSummary[];
  tickets?: EventTicketSummary[];
  onClick?: () => void;
}

export const EventCard = ({ event, rsvps, tickets, onClick }: EventCardProps) => (
  <EventInviteCard event={event} rsvps={rsvps} tickets={tickets} onClick={onClick} />
);
