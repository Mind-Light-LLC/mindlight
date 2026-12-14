/**
 * Ticketing (`ticketing`): seats sold against the seats there are for the next event, and
 * the ticket types on offer. With nothing sold the face says "No tickets sold yet" and shows
 * no number: a bare zero reads like a result. An event with no ticket types and no price is
 * free admission, and its RSVPs are counted on the Next event card. Pure.
 */
import type { FigureModel, StencilStatus, StencilView } from '@features/widgets';
import {
  nextEventOf,
  seatsOf,
  soldCount,
  type EventsPageData,
  type EventsPageTicketType,
} from '../data/eventsPageData';
import {
  SUMMARY_LINE,
  countText,
  dayLabel,
  dayStart,
  plural,
  readNotReady,
  type FaceFigure,
  type FaceModel,
  type FaceSize,
} from './faceModel';

export const NOTHING_SOLD = 'No tickets sold yet';
export const FREE_ADMISSION = 'Free admission';
export const SALES_MISSING = 'Ticket sales are not available';
export const TYPES_LOADING = 'Loading ticket types.';
export const TYPES_FAILED = 'Ticket types could not be loaded.';

export interface TicketTypeRow {
  id: string;
  label: string;
  /** "12 of 120 sold", or "None sold yet". Null when ticket sales are not available. */
  sold: string | null;
}

export interface TicketingReady {
  eventId: string;
  eventTitle: string;
  /** Seats sold against the seats there are. Null when none are sold or the count is unknown. */
  figure: FaceFigure | null;
  headline: string;
  line: string;
  /** "Sales open today". Null when no ticket type records when its sales open. */
  salesNote: string | null;
  /** Tall and up: one row per ticket type. */
  rows: TicketTypeRow[];
}

export type TicketingFace = FaceModel<TicketingReady>;

export type TicketingFaceInput = Pick<
  EventsPageData,
  'events' | 'tickets' | 'ticketTypes' | 'reads'
>;

const money = (amount: number): string => `$${amount.toLocaleString('en-US')}`;
const labelOf = (type: EventsPageTicketType): string =>
  `${type.name} ${type.price > 0 ? money(type.price) : 'free'}`;

function soldLine(sold: number, limit: number | null, none: string): string {
  if (sold === 0) return none;
  return limit ? `${sold} of ${limit} sold` : `${sold} sold, no seat limit set`;
}

/** When sales open, from the earliest start a ticket type records. */
function salesNoteOf(types: readonly EventsPageTicketType[], now: Date): string | null {
  const starts = types.flatMap((type) => (type.salesStartAt ? [new Date(type.salesStartAt)] : []));
  const first = starts.sort((a, b) => a.getTime() - b.getTime())[0];
  if (!first || Number.isNaN(first.getTime())) return null;
  if (dayStart(first) > dayStart(now)) return `Sales open ${dayLabel(first)}`;
  return dayStart(first) === dayStart(now) ? 'Sales open today' : 'On sale';
}

/** The Ticketing face: what is sold of what there is, then each ticket type as it grows. */
export function ticketingFace(
  input: TicketingFaceInput,
  size: FaceSize,
  now: Date = new Date(),
): TicketingFace {
  const notReady = readNotReady(input.reads.workspace, 'Could not load your events.');
  if (notReady) return notReady;
  const event = nextEventOf(input.events, now);
  if (!event) return { state: 'empty', sentence: 'No upcoming event to sell tickets for.' };

  const { tickets } = input;
  const seats = seatsOf(event);
  const price = Number(event.ticket_price) > 0 ? Number(event.ticket_price) : 0;
  // Types held for another event are not this event's: until its own arrive, they are loading.
  const stale = input.ticketTypes !== null && input.ticketTypes.eventId !== event.id;
  const typesState = stale ? 'loading' : input.reads.ticketTypes.state;
  const types = typesState === 'ready' ? (input.ticketTypes?.types ?? []) : [];
  const free = typesState === 'ready' && types.length === 0 && price === 0;
  const sold = tickets && soldCount(event.id, tickets);
  const typesLine = {
    loading: TYPES_LOADING,
    failed: TYPES_FAILED,
    ready: types.length > 0 ? `${types.map(labelOf).join(', ')}.` : `General ${money(price)}.`,
  }[typesState];
  const seatsLine = seats
    ? `${seats} ${plural(seats, 'seat', 'seats')} in all.`
    : 'No seat limit set.';
  return {
    state: 'ready',
    eventId: event.id,
    eventTitle: event.title,
    figure:
      sold && !free
        ? { value: sold, unit: seats ? `of ${seats} sold` : 'sold, no seat limit set' }
        : null,
    headline: free
      ? FREE_ADMISSION
      : sold === null
        ? SALES_MISSING
        : soldLine(sold, seats, NOTHING_SOLD),
    line: free ? seatsLine : `${typesLine} ${seatsLine}`,
    salesNote: salesNoteOf(types, now),
    rows:
      size === 'tall' || size === 'large'
        ? types.map((type) => ({
            id: type.id,
            label: labelOf(type),
            sold:
              tickets &&
              soldLine(soldCount(event.id, tickets, type.id), type.quantityTotal, 'None sold yet'),
          }))
        : [],
  };
}

function ticketingStatus(face: TicketingReady): StencilStatus {
  if (face.headline === SALES_MISSING) {
    return { label: 'Sales unavailable', tone: 'warn' };
  }
  if (face.salesNote) {
    const ok = face.salesNote === 'On sale' || face.salesNote === 'Sales open today';
    return { label: face.salesNote, tone: ok ? 'ok' : 'quiet' };
  }
  if (face.headline === FREE_ADMISSION) {
    return { label: FREE_ADMISSION, tone: 'quiet' };
  }
  if (face.headline === NOTHING_SOLD) {
    return { label: NOTHING_SOLD, tone: 'quiet' };
  }
  return { label: 'On sale', tone: 'ok' };
}

/** Maps a `TicketingFace` onto `FigureModel`, hiding event title and tier prices at `summary`. */
export function ticketingFigureModel(face: TicketingFace, view: StencilView): FigureModel {
  if (face.state !== 'ready') {
    return {
      value: { display: '0', unit: 'tickets sold', zero: true },
      status: { label: 'No event', tone: 'quiet' },
      line: face.state === 'empty' ? face.sentence : 'Could not load your events.',
      action: { label: 'Manage tickets' },
    };
  }
  let value: FigureModel['value'];
  if (face.headline === SALES_MISSING) {
    value = { display: 'Not available', unit: 'ticket sales' };
  } else if (face.headline === FREE_ADMISSION) {
    value = { display: 'Free', unit: 'admission' };
  } else if (face.figure !== null) {
    value = { display: countText(face.figure.value), unit: face.figure.unit };
  } else {
    value = { display: '0', unit: 'tickets sold', zero: true };
  }
  const summaryLine = `${face.headline}. ${SUMMARY_LINE}`;
  return {
    value,
    status: ticketingStatus(face),
    line: view.visibility === 'summary' ? summaryLine : `${face.eventTitle} · ${face.line}`,
    action: { label: 'Manage tickets', target: { item: face.eventId } },
  };
}
