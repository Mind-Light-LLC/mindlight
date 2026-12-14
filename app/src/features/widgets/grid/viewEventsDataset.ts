/**
 * The `event_rsvps` view dataset: RSVP counts per event against the event's
 * capacity, for goal cards such as "61 of 120 for the Gala".
 *
 * Aggregate only by construction. The RSVP read selects `event_id`, `status`
 * and `created_at` and nothing else, so attendee names, emails and phones never
 * reach the browser through this card. Schema verified live 2026-12-09
 * (`.claude/plans/phil-widget-view-descriptor/schema-attestation.md`).
 */
import { eventsApi } from '@api/domains/events';

/** One event with its RSVP totals. Never carries a person. */
export interface EventRsvpViewRow {
  id: string;
  title: string;
  eventAt: string | null;
  /** Registration deadline, else the event date. */
  closeAt: string | null;
  /** `nonprofit_events.max_capacity`; 0 when the event has no cap. */
  capacityCount: number;
  rsvpCount: number;
  /** RSVPs created in the last {@link NEW_RSVP_WINDOW_DAYS} days. */
  newRsvpCount: number;
}

/** The bucket shape `viewNormalize` evaluates (kept structural to avoid a cycle). */
export interface EventRsvpBucket {
  id: string;
  recordLabel: string;
  groupLabel: string;
  sublabel: string;
  value: number;
  ratio: number;
  startPct: number;
  widthPct: number;
}

export const NEW_RSVP_WINDOW_DAYS = 7;
const DAY_MS = 86_400_000;
/** Upper bound on RSVP rows read per card; counts are exact below it. */
const RSVP_READ_LIMIT = 5_000;
const MAX_EVENTS = 12;
/** Statuses that hold a seat. `cancelled` and `waitlisted` do not. */
const SEAT_STATUSES = new Set(['committed', 'attending', 'checked_in']);

type UnknownRow = Readonly<Record<string, unknown>>;

const asRows = (value: unknown): UnknownRow[] =>
  Array.isArray(value)
    ? value.filter((item): item is UnknownRow => Boolean(item) && typeof item === 'object')
    : [];
const text = (row: UnknownRow, key: string): string => {
  const val = row[key];
  return typeof val === 'string' ? val.trim() : '';
};
const count = (row: UnknownRow, key: string): number => {
  const val = Number(row[key]);
  return Number.isFinite(val) && val > 0 ? Math.round(val) : 0;
};
const timeOf = (iso: string | null): number => {
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
};

/**
 * Join events and RSVP rows into per-event totals. Events that ended more than a
 * day before `now` are left out, soonest first. Pure, so tests pin it directly.
 */
export function mapEventRsvpRows(
  eventsRaw: unknown,
  rsvpsRaw: unknown,
  now: Date = new Date(),
): EventRsvpViewRow[] {
  const nowMs = now.getTime();
  const newSince = nowMs - NEW_RSVP_WINDOW_DAYS * DAY_MS;
  const totals = new Map<string, { seats: number; fresh: number }>();
  for (const rsvp of asRows(rsvpsRaw)) {
    const status = text(rsvp, 'status') || 'committed';
    const eventId = text(rsvp, 'event_id');
    if (!eventId || !SEAT_STATUSES.has(status)) continue;
    const entry = totals.get(eventId) ?? { seats: 0, fresh: 0 };
    entry.seats += 1;
    if (Date.parse(text(rsvp, 'created_at')) >= newSince) entry.fresh += 1;
    totals.set(eventId, entry);
  }
  return asRows(eventsRaw)
    .map((event, idx) => {
      const id = text(event, 'id') || `event-${idx}`;
      const eventAt = text(event, 'event_date') || null;
      const tally = totals.get(id) ?? { seats: 0, fresh: 0 };
      return {
        id,
        title: text(event, 'title') || 'Event',
        eventAt,
        closeAt: text(event, 'registration_deadline') || eventAt,
        capacityCount: count(event, 'max_capacity'),
        rsvpCount: tally.seats,
        newRsvpCount: tally.fresh,
      };
    })
    .filter((row) => timeOf(row.eventAt) >= nowMs - DAY_MS)
    .sort((a, b) => timeOf(a.eventAt) - timeOf(b.eventAt))
    .slice(0, MAX_EVENTS);
}

/** Minimal shape of the PostgREST builder this read uses. */
interface RsvpQueryBuilder {
  select(columns: string): RsvpQueryBuilder;
  in(column: string, values: readonly string[]): RsvpQueryBuilder;
  limit(rows: number): RsvpQueryBuilder;
}

/** Live read for one organization. Empty when the organization has no events. */
export async function loadEventRsvpRows(nonprofitId: string): Promise<EventRsvpViewRow[]> {
  const eventsRes = await eventsApi.list(nonprofitId);
  const events = asRows(eventsRes?.data);
  const ids = events.map((event) => text(event, 'id')).filter(Boolean);
  if (!ids.length) return [];
  const rsvpsRes = await eventsApi.queryRsvps((q: RsvpQueryBuilder) =>
    q.select('event_id, status, created_at').in('event_id', ids).limit(RSVP_READ_LIMIT),
  );
  return mapEventRsvpRows(events, rsvpsRes?.data);
}

const pctOf = (part: number, whole: number): number =>
  whole > 0 ? Math.max(0, Math.min(100, Math.round((part / whole) * 100))) : 0;

/** Evaluator buckets: one per event, grouped by whether RSVPs are still open. */
export function normalizeEventRows(
  rows: readonly EventRsvpViewRow[],
  now: Date = new Date(),
): EventRsvpBucket[] {
  return rows.map((row, i) => {
    const open = timeOf(row.closeAt) >= now.getTime();
    return {
      id: row.id,
      recordLabel: row.title,
      groupLabel: open ? 'Open' : 'Closed',
      sublabel: row.capacityCount
        ? `${row.rsvpCount} of ${row.capacityCount}`
        : `${row.rsvpCount} RSVPs`,
      value: row.rsvpCount,
      ratio: pctOf(row.rsvpCount, row.capacityCount),
      startPct: 10 + i * 18,
      widthPct: 28,
    };
  });
}

/** Goal-card headline: "61 of 120" for one event, totals across several. */
export function eventRsvpHeadline(rows: readonly EventRsvpViewRow[]): {
  value: string;
  sub: string;
} {
  const seats = rows.reduce((acc, row) => acc + row.rsvpCount, 0);
  const capacity = rows.reduce((acc, row) => acc + row.capacityCount, 0);
  const fresh = rows.reduce((acc, row) => acc + row.newRsvpCount, 0);
  const capped = rows.length > 0 && rows.every((row) => row.capacityCount > 0);
  const value = capped ? `${seats} of ${capacity}` : `${seats} RSVPs`;
  const where = rows.length === 1 ? (rows[0]?.title ?? 'this event') : `${rows.length} events`;
  return { value, sub: `${fresh} new this week across ${where}` };
}
