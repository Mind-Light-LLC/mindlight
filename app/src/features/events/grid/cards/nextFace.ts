/**
 * Next event (`next`): the soonest event that has not started, how far off it is, and its
 * three counts, each against what it is out of. A count the record does not hold is left
 * out with one sentence saying so: volunteer shifts are not recorded yet, so that tally
 * never reads as zero. Pure.
 */
import type { FigureModel, StencilView } from '@features/widgets';
import {
  computeDaysUntilEvent,
  formatEventDateParts,
  formatNextEventEyebrow,
  resolveEventLocationLabel,
} from '../../utils/eventDisplayUtils';
import {
  goingCount,
  nextEventOf,
  seatsOf,
  soldCount,
  type EventsPageData,
} from '../data/eventsPageData';
import {
  SUMMARY_LINE,
  countText,
  plural,
  readNotReady,
  type FaceModel,
  type FaceSize,
  type FaceTally,
} from './faceModel';

export const RSVPS_MISSING = 'RSVPs are not available.';
export const TICKETS_MISSING = 'Ticket sales are not available.';
export const SHIFTS_MISSING = 'Volunteer shifts are not recorded yet.';

export interface NextReady {
  eventId: string;
  /** "NEXT · IN 15 DAYS", as the Overview tab words it. */
  eyebrow: string;
  daysUntil: number;
  /** The date badge: "DEC" and 1. */
  date: { month: string; day: number };
  title: string;
  line: string;
  seats: number | null;
  /** Wide and up: RSVPs, tickets and volunteer shifts. */
  tallies: FaceTally[];
}

export type NextFace = FaceModel<NextReady>;

export type NextFaceInput = Pick<
  EventsPageData,
  'events' | 'rsvps' | 'tickets' | 'volunteerShifts' | 'reads'
>;

function tally(label: string, value: number | null, unit: string, missing: string): FaceTally {
  return value === null
    ? { label, figure: null, note: missing }
    : { label, figure: { value, unit }, note: null };
}

/** The Next event face: the date and title at 1x1, and the three tallies as it grows. */
export function nextFace(input: NextFaceInput, size: FaceSize, now: Date = new Date()): NextFace {
  const notReady = readNotReady(input.reads.workspace, 'Could not load your events.');
  if (notReady) return notReady;
  const event = nextEventOf(input.events, now);
  if (!event) return { state: 'empty', sentence: 'No upcoming events scheduled.' };

  const when = new Date(event.event_date);
  const seats = seatsOf(event);
  const shifts = input.volunteerShifts?.[event.id] ?? null;
  const tallies = [
    tally(
      'RSVPs',
      input.rsvps && goingCount(event.id, input.rsvps),
      seats ? `of ${seats}` : 'answered, no seat limit set',
      RSVPS_MISSING,
    ),
    tally(
      'Tickets',
      input.tickets && soldCount(event.id, input.tickets),
      seats ? `of ${seats} sold` : 'sold, no seat limit set',
      TICKETS_MISSING,
    ),
    tally(
      'Volunteers',
      shifts && shifts.filled,
      shifts ? `of ${shifts.total} ${plural(shifts.total, 'shift', 'shifts')} filled` : '',
      SHIFTS_MISSING,
    ),
  ];
  const place = resolveEventLocationLabel(event);
  const seatsLine = seats ? `${seats} ${plural(seats, 'seat', 'seats')}` : 'Open capacity';
  return {
    state: 'ready',
    eventId: event.id,
    eyebrow: formatNextEventEyebrow(event.event_date, now),
    daysUntil: computeDaysUntilEvent(event.event_date, now),
    date: {
      month: when.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
      day: when.getDate(),
    },
    title: event.title,
    line: `${formatEventDateParts(event.event_date).time} · ${place} · ${seatsLine}`,
    seats,
    tallies: size === '1x1' ? [] : tallies,
  };
}

/** Maps a `NextFace` onto `FigureModel`, keeping `summary` free of event title and venue. */
export function nextFigureModel(face: NextFace, view: StencilView): FigureModel {
  if (face.state !== 'ready') {
    return {
      value: { display: '0', unit: 'days away', zero: true },
      status: { label: 'No event', tone: 'quiet' },
      line: face.state === 'empty' ? face.sentence : 'Could not load your events.',
      action: { label: 'Open event overview' },
    };
  }
  const value =
    face.daysUntil === 0
      ? { display: 'Today' }
      : {
          display: countText(face.daysUntil),
          unit: face.daysUntil === 1 ? 'day away' : 'days away',
        };
  const status = {
    label: `${face.date.month} ${face.date.day}`,
    tone: (face.daysUntil <= 3 ? 'warn' : 'ok') as 'warn' | 'ok',
  };
  let line: string;
  if (view.visibility === 'summary') {
    const seatsPart = face.seats
      ? `${countText(face.seats)} ${plural(face.seats, 'seat', 'seats')} on the next event.`
      : 'Next event scheduled.';
    line = `${seatsPart} ${SUMMARY_LINE}`;
  } else if (view.sizeClass === '1x1' || face.tallies.length === 0) {
    line = `${face.title} · ${face.line}`;
  } else {
    const tallySummary = face.tallies
      .map((t) =>
        t.figure ? `${t.label}: ${countText(t.figure.value)} ${t.figure.unit}` : (t.note ?? ''),
      )
      .filter(Boolean)
      .join(' · ');
    line = tallySummary
      ? `${face.title} · ${face.line} · ${tallySummary}`
      : `${face.title} · ${face.line}`;
  }
  return {
    value,
    status,
    line,
    action: { label: 'Open event overview', target: { item: face.eventId } },
  };
}
