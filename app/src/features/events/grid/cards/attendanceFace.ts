/**
 * Attendance (`attendance`): who is checked in or on the guest list for the active event,
 * against total guests or seat limit. Missing RSVP lists never render as zero. Pure.
 */
import type { FigureModel, StencilStatus, StencilView } from '@features/widgets';
import {
  nextEventOf,
  seatsOf,
  type EventsPageData,
  type EventsPageEvent,
  type EventsPageRsvp,
} from '../data/eventsPageData';
import {
  SUMMARY_LINE,
  countText,
  dayLabel,
  plural,
  readNotReady,
  type FaceFigure,
  type FaceModel,
  type FaceSize,
} from './faceModel';

export const ATTENDANCE_RSVPS_MISSING = 'RSVPs are not available.';
export const NO_CHECKINS_YET = 'No guests checked in yet';
export const NO_GUESTS_YET = 'No guests on the list yet';

export interface AttendanceReady {
  eventId: string;
  eventTitle: string;
  figure: FaceFigure | null;
  headline: string;
  line: string;
  lastEventNote: string | null;
}

export type AttendanceFace = FaceModel<AttendanceReady>;
export type AttendanceFaceInput = Pick<EventsPageData, 'events' | 'rsvps' | 'reads'>;

const latestPastEvent = (events: readonly EventsPageEvent[], now: Date): EventsPageEvent | null =>
  events
    .filter((e) => new Date(e.event_date).getTime() < now.getTime())
    .sort((a, b) => new Date(b.event_date).getTime() - new Date(a.event_date).getTime())[0] ?? null;

function countsFor(eventId: string, rsvps: readonly EventsPageRsvp[]) {
  const standing = rsvps.filter((r) => r.eventId === eventId && r.status !== 'cancelled');
  return {
    checkedIn: standing.filter((r) => r.status === 'checked_in').length,
    expected: standing.length,
  };
}

export function attendanceFace(
  input: AttendanceFaceInput,
  size: FaceSize,
  now: Date = new Date(),
): AttendanceFace {
  const notReady = readNotReady(input.reads.workspace, 'Could not load your events.');
  if (notReady) return notReady;

  const upcoming = nextEventOf(input.events, now);
  const past = latestPastEvent(input.events, now);
  const event = upcoming ?? past;
  if (!event) return { state: 'empty', sentence: 'No events on record to check guests in for.' };

  const line = `${event.title} · ${dayLabel(new Date(event.event_date))}`;
  const base = { state: 'ready' as const, eventId: event.id, eventTitle: event.title, line };
  if (input.rsvps === null) {
    return { ...base, figure: null, headline: ATTENDANCE_RSVPS_MISSING, lastEventNote: null };
  }

  const { checkedIn, expected } = countsFor(event.id, input.rsvps);
  const seats = seatsOf(event);
  const figure: FaceFigure | null =
    checkedIn > 0
      ? { value: checkedIn, unit: `of ${expected} checked in` }
      : expected > 0
        ? {
            value: expected,
            unit: seats
              ? `of ${seats} on the guest list`
              : `${plural(expected, 'guest', 'guests')} on the guest list`,
          }
        : null;
  const headline =
    checkedIn > 0
      ? `${checkedIn} of ${expected} checked in`
      : expected > 0
        ? NO_CHECKINS_YET
        : NO_GUESTS_YET;
  const pastCounts = upcoming && past ? countsFor(past.id, input.rsvps) : null;
  const lastEventNote =
    size !== '1x1' && past && pastCounts && pastCounts.expected > 0
      ? `Last event: ${pastCounts.checkedIn} of ${pastCounts.expected} checked in at ${past.title}.`
      : null;

  return { ...base, figure, headline, lastEventNote };
}

function attendanceStatus(face: AttendanceReady): StencilStatus {
  if (face.headline === ATTENDANCE_RSVPS_MISSING) {
    return { label: 'RSVPs unavailable', tone: 'warn' };
  }
  if (face.headline === NO_CHECKINS_YET) return { label: NO_CHECKINS_YET, tone: 'quiet' };
  if (face.headline === NO_GUESTS_YET) return { label: NO_GUESTS_YET, tone: 'quiet' };
  return { label: 'Checked in', tone: 'ok' };
}

/** Maps `AttendanceFace` onto `FigureModel`, never showing missing RSVPs as 0. */
export function attendanceFigureModel(face: AttendanceFace, view: StencilView): FigureModel {
  if (face.state !== 'ready') {
    return {
      value: { display: '0', unit: 'checked in', zero: true },
      status: { label: 'No event', tone: 'quiet' },
      line: face.state === 'empty' ? face.sentence : 'Could not load your events.',
      action: { label: 'Open door check-in' },
    };
  }
  const rsvpsMissing = face.headline === ATTENDANCE_RSVPS_MISSING;
  const value: FigureModel['value'] = rsvpsMissing
    ? { display: 'Not available', unit: 'guest list' }
    : face.figure !== null
      ? { display: countText(face.figure.value), unit: face.figure.unit }
      : { display: '0', unit: 'guests on list', zero: true };
  let line: string;
  if (view.visibility === 'summary') {
    line = rsvpsMissing ? `${ATTENDANCE_RSVPS_MISSING} ${SUMMARY_LINE}` : SUMMARY_LINE;
  } else if (rsvpsMissing) {
    line = `${ATTENDANCE_RSVPS_MISSING} ${face.line}`;
  } else {
    line = face.lastEventNote ? `${face.line} · ${face.lastEventNote}` : face.line;
  }
  return {
    value,
    status: attendanceStatus(face),
    line,
    action: { label: 'Open door check-in', target: { item: face.eventId } },
  };
}
