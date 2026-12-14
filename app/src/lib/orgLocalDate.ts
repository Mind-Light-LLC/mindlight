/**
 * Calendar dates for the organization.
 *
 * A date-only value (a deadline, a gift, a balance) is a civil day, not an
 * instant. `Date.toISOString().slice(0, 10)` is the UTC day, so after 4pm
 * Pacific it is already tomorrow. Callers that mean "today" use `orgLocalDate`.
 *
 * The zone is the organization's IANA timezone when one is known. When it is
 * missing or not a real zone, the browser (or this runtime) timezone is used.
 * A missing zone is never rewritten to America/Los_Angeles.
 *
 * `utcDateOnly` is the UTC calendar day of an instant that was built in UTC
 * (a `Date.UTC` constructor, or a YYYY-MM-DD round-trip). It is the only other
 * function allowed to slice an ISO string. The source ban lives next to the
 * tests for this file.
 */

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidIanaTimeZone(timeZone: string): boolean {
  const zone = timeZone.trim();
  if (!zone) return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: zone }).format(0);
    return true;
  } catch {
    return false;
  }
}

/** The runtime's IANA zone, or null when Intl cannot name one. */
export function browserTimeZone(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof zone === 'string' && isValidIanaTimeZone(zone) ? zone : null;
  } catch {
    return null;
  }
}

/**
 * Org zone when it is a real IANA name, otherwise the browser zone.
 * Returns null only when neither can be resolved. Callers then use the
 * Date's own local calendar parts, which are the runtime zone, not a
 * hardcoded Pacific default.
 */
export function resolveCalendarTimeZone(orgTimeZone?: string | null): string | null {
  const trimmed = orgTimeZone?.trim() ?? '';
  if (trimmed && isValidIanaTimeZone(trimmed)) return trimmed;
  return browserTimeZone();
}

function localCalendarParts(now: Date): string {
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatInZone(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  if (!year || !month || !day || !ISO_DAY.test(`${year}-${month}-${day}`)) {
    return localCalendarParts(now);
  }
  return `${year}-${month}-${day}`;
}

/**
 * YYYY-MM-DD for `now` in the org timezone, or the browser timezone when the
 * org has none. `now` defaults to the current instant.
 */
export function orgLocalDate(now: Date = new Date(), orgTimeZone?: string | null): string {
  const zone = resolveCalendarTimeZone(orgTimeZone);
  if (!zone) return localCalendarParts(now);
  return formatInZone(now, zone);
}

/** UTC calendar day. For instants constructed with `Date.UTC`, not for "today". */
export function utcDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}
