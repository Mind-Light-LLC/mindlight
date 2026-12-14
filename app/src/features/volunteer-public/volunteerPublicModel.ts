/**
 * Turns raw `volunteer_opportunities` rows into what a stranger reads.
 *
 * PURE TS: no React, no `@api`, no browser globals beyond `Intl`, so the shape
 * of the public listing is testable without rendering anything.
 *
 * The rows arrive as `unknown[]` because `fetchDiscoveryProfile` types them
 * that way, and every field below is optional on the live table. Nothing here
 * invents a value: a missing field means the line is not rendered, never a
 * placeholder. The page a nonprofit hands to a volunteer is not the place to
 * guess.
 */

export interface PublicVolunteerOpportunity {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  /** Formatted date or date range (with shift window when present). Null when the posting names none. */
  when: string | null;
  /** Formatted place, or the remote label. Null when neither is known. */
  where: string | null;
  isVirtual: boolean;
  /** Spots left, or null when the posting sets no target. Never negative. */
  spotsRemaining: number | null;
  requirements: string | null;
  skills: string[];
  /** The posting's own contact, which takes precedence over the org's. */
  contactEmail: string | null;
  contactName: string | null;
  /**
   * Freshness, as the coordination loop requires of a published subset
   * (docs/product/COORDINATION_LOOP.md, step 2): when the organization posted
   * it and when it last changed, formatted. Null when the row carries none.
   */
  postedAt: string | null;
  updatedAt: string | null;
}

function str(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asPlainRecord(value: unknown): Record<string, unknown> | null {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Formats an ISO date without a timezone shift for date-only values. */
export function formatOpportunityDate(value: string | null): string | null {
  if (!value) return null;
  // A date-only column ('2026-09-13') parses as UTC midnight, which renders as
  // the previous day west of Greenwich. Reading the parts directly avoids it.
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Formats shift hours from `recurrence_details` (`shifts` string/array or
 * `startTime` + `endTime`, e.g. `"8:00 AM - 5:00 PM"`).
 */
export function formatOpportunityShiftWindow(
  recurrenceDetails: Record<string, unknown> | null | undefined,
): string | null {
  if (!recurrenceDetails) return null;
  const directShifts = str(recurrenceDetails.shifts);
  if (directShifts) return directShifts;
  if (Array.isArray(recurrenceDetails.shifts)) {
    const joined = recurrenceDetails.shifts
      .map((entry) => str(entry))
      .filter((entry): entry is string => entry !== null)
      .join(', ');
    if (joined.length > 0) return joined;
  }
  const startTime = str(recurrenceDetails.startTime) ?? str(recurrenceDetails.start_time);
  const endTime = str(recurrenceDetails.endTime) ?? str(recurrenceDetails.end_time);
  if (startTime && endTime) return `${startTime} - ${endTime}`;
  if (startTime) return startTime;
  if (endTime) return `Until ${endTime}`;
  return null;
}

export function formatOpportunityWhen(row: {
  start_date?: unknown;
  end_date?: unknown;
  recurrence?: unknown;
  recurrence_details?: unknown;
}): string | null {
  const start = formatOpportunityDate(str(row.start_date));
  const end = formatOpportunityDate(str(row.end_date));
  const recurrence = str(row.recurrence);
  const repeats = recurrence && recurrence !== 'one_time' ? recurrence.replace(/_/g, ' ') : null;
  const shiftWindow = formatOpportunityShiftWindow(asPlainRecord(row.recurrence_details));

  const range = start && end && end !== start ? `${start} to ${end}` : start;
  const datePart = !range
    ? repeats
      ? `Repeats ${repeats}`
      : null
    : repeats
      ? `${range}, repeats ${repeats}`
      : range;

  if (datePart && shiftWindow) return `${datePart} · ${shiftWindow}`;
  return datePart ?? shiftWindow;
}

export function formatOpportunityWhere(row: {
  is_virtual?: unknown;
  location?: unknown;
  address?: unknown;
  city?: unknown;
  state?: unknown;
  zip?: unknown;
}): string | null {
  if (row.is_virtual === true) return 'Remote';
  const parts = [
    str(row.location),
    str(row.address),
    str(row.city),
    str(row.state),
    str(row.zip),
  ].filter((part): part is string => Boolean(part));
  // A location string often already contains the city or street, so do not repeat exact parts.
  const deduped = parts.filter(
    (part, index) => parts.findIndex((p) => p.toLowerCase() === part.toLowerCase()) === index,
  );
  return deduped.length > 0 ? deduped.join(', ') : null;
}

export function spotsRemaining(row: {
  volunteers_needed?: unknown;
  volunteers_filled?: unknown;
}): number | null {
  const needed = num(row.volunteers_needed);
  if (needed === null || needed <= 0) return null;
  const filled = num(row.volunteers_filled) ?? 0;
  return Math.max(0, needed - filled);
}

/** Human label for the taxonomy value stored on the row. */
export function formatCategory(value: string | null): string | null {
  if (!value) return null;
  return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Normalizes the rows the public profile fetch already returns.
 *
 * Rows without a title are dropped rather than rendered as an untitled card:
 * `title` is NOT NULL on the table, so a row missing one is a shape surprise,
 * and the honest response to a surprise on a public page is to show less.
 */
export function toPublicOpportunities(
  rows: unknown[] | null | undefined,
): PublicVolunteerOpportunity[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
    .map((row) => {
      const id = str(row.id);
      const title = str(row.title);
      if (!id || !title) return null;
      return {
        id,
        title,
        description: str(row.description),
        category: formatCategory(str(row.category)),
        when: formatOpportunityWhen(row),
        where: formatOpportunityWhere(row),
        isVirtual: row.is_virtual === true,
        spotsRemaining: spotsRemaining(row),
        requirements: str(row.requirements),
        skills: Array.isArray(row.skills_needed)
          ? row.skills_needed.filter((s): s is string => typeof s === 'string' && s.trim() !== '')
          : [],
        contactEmail: str(row.contact_email),
        contactName: str(row.contact_name),
        postedAt: formatOpportunityDate(str(row.created_at)),
        updatedAt: formatOpportunityDate(str(row.updated_at)),
      } satisfies PublicVolunteerOpportunity;
    })
    .filter((row): row is PublicVolunteerOpportunity => row !== null);
}
