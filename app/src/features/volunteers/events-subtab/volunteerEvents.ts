/**
 * What the Events subtab is allowed to say about a real event.
 *
 * PURE TS: no React, no `@api`, no browser globals beyond `Intl`, so every rule
 * below is directly testable. Same standard as
 * `blueprint/volunteerOpportunityDraftContract.ts` next door.
 *
 * WHY THIS EXISTS. The subtab used to map over two empty constants
 * (`UPCOMING_EVENTS`, `PAST_EVENTS`) and its card read `event.volunteers.signed`
 * and `event.volunteers.needed`, which are not columns and never were. There is
 * no volunteer-to-event link in the schema: `nonprofit_events` carries
 * `max_capacity` and `current_attendees`, both of which count REGISTRATIONS,
 * and `volunteer_signups` hangs off `volunteer_opportunities`, not off an
 * event. So the helpers here deliberately expose registration, labelled as
 * registration, and there is no function that returns a volunteer count for an
 * event. Inventing one is the failure mode this file is written against.
 */

/**
 * The subset of `public.nonprofit_events` this surface reads.
 *
 * Every field is optional except `id` because the rows arrive through
 * `eventsApi.list`, which selects `*` and is typed loosely at the boundary.
 * `event_date` is NOT NULL in the live schema; it is optional here only so a
 * malformed row cannot throw on render.
 */
export interface VolunteerEventRecord {
  id: string;
  title?: string | null;
  event_date?: string | null;
  end_time?: string | null;
  location?: string | null;
  venue?: string | null;
  is_virtual?: boolean | null;
  max_capacity?: number | null;
  current_attendees?: number | null;
  status?: string | null;
  event_metadata?: unknown;
}

export interface SplitEvents {
  upcoming: VolunteerEventRecord[];
  past: VolunteerEventRecord[];
}

/** Formatting options, so tests can pin a timezone and the app can stay local. */
export interface EventFormatOptions {
  timeZone?: string;
  locale?: string;
}

const parseDate = (value?: string | null): Date | null => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/** Cancelled events are not staffing work, so they never reach the upcoming grid. */
export const isCancelled = (event: VolunteerEventRecord): boolean =>
  (event.status ?? '').toLowerCase() === 'cancelled';

/**
 * The composer's kind chip, which it writes to `event_metadata.kind`. This is
 * the only volunteer signal an event actually carries, and most rows do not
 * carry it, so it is used to BADGE an event and never to filter the list.
 */
export const eventKind = (event: VolunteerEventRecord): string | null => {
  const metadata = event.event_metadata;
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null;
  const kind = (metadata as Record<string, unknown>).kind;
  return typeof kind === 'string' && kind.trim() ? kind.trim() : null;
};

/** True when the organizer picked the composer's "Volunteer Day" chip. */
export const isVolunteerDay = (event: VolunteerEventRecord): boolean =>
  eventKind(event) === 'volunteer';

/**
 * Sort the org's events into what is still ahead and what already happened.
 *
 * Rows whose `event_date` will not parse are dropped from both lists rather
 * than guessed into one: a date the code cannot read is not a date it may
 * assert. The column is NOT NULL live, so this is a defensive path.
 */
export const splitEventsByDate = (
  events: readonly VolunteerEventRecord[],
  nowIso: string,
): SplitEvents => {
  const now = parseDate(nowIso)?.getTime() ?? Date.now();
  const upcoming: Array<{ at: number; event: VolunteerEventRecord }> = [];
  const past: Array<{ at: number; event: VolunteerEventRecord }> = [];

  events.forEach((event) => {
    const at = parseDate(event.event_date)?.getTime();
    if (at === undefined) return;
    if (at >= now) {
      if (!isCancelled(event)) upcoming.push({ at, event });
      return;
    }
    past.push({ at, event });
  });

  return {
    upcoming: upcoming.sort((a, b) => a.at - b.at).map((entry) => entry.event),
    past: past.sort((a, b) => b.at - a.at).map((entry) => entry.event),
  };
};

/** "Sat, Sep 13, 2026", or null when the row has no readable date. */
export const formatEventDay = (
  value?: string | null,
  { timeZone, locale = 'en-US' }: EventFormatOptions = {},
): string | null => {
  const date = parseDate(value);
  if (!date) return null;
  return date.toLocaleDateString(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(timeZone ? { timeZone } : {}),
  });
};

const formatClock = (date: Date, { timeZone, locale = 'en-US' }: EventFormatOptions): string =>
  date.toLocaleTimeString(locale, {
    hour: 'numeric',
    minute: '2-digit',
    ...(timeZone ? { timeZone } : {}),
  });

/**
 * "6:00 PM" or "6:00 PM to 9:00 PM". Returns null with no readable start, so a
 * caller renders nothing rather than an empty separator.
 */
export const formatEventTime = (
  event: VolunteerEventRecord,
  options: EventFormatOptions = {},
): string | null => {
  const start = parseDate(event.event_date);
  if (!start) return null;
  const end = parseDate(event.end_time);
  const startLabel = formatClock(start, options);
  if (!end || end.getTime() <= start.getTime()) return startLabel;
  return `${startLabel} to ${formatClock(end, options)}`;
};

/** Where it happens, in the order a coordinator would want it. */
export const describeEventPlace = (event: VolunteerEventRecord): string | null => {
  const venue = event.venue?.trim();
  if (venue) return venue;
  const location = event.location?.trim();
  if (location) return location;
  return event.is_virtual ? 'Virtual' : null;
};

export interface EventRegistration {
  /** `current_attendees`, floored at zero. */
  registered: number;
  /** `max_capacity` when the organizer set one, else null. */
  capacity: number | null;
}

/**
 * Registration, and only registration.
 *
 * `capacity` is null unless the organizer set a positive `max_capacity`, which
 * is what lets the card decide between a progress bar (a real denominator
 * exists) and a bare count. A zero or absent capacity is "not set", not "full".
 */
export const registrationOf = (event: VolunteerEventRecord): EventRegistration => {
  const registered = Math.max(0, Math.trunc(Number(event.current_attendees) || 0));
  const rawCapacity = Math.trunc(Number(event.max_capacity) || 0);
  return { registered, capacity: rawCapacity > 0 ? rawCapacity : null };
};
