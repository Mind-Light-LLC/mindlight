import type { CalendlyAvailableSlot } from '@api';
import { utcDateOnly } from '@lib/orgLocalDate';
import type { SchedulerDayGroup } from './schedulerTypes';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Calendar days on one page: the stepper moves this many and the range label names them. */
export const PAGE_DAYS = 7;
/** Where the first page starts asking: just past the Edge function's 90 s minimum lead. */
const FIRST_PAGE_LEAD_MS = 120_000;
/** Calendly start times sit on 5-minute marks or coarser: a shorter gap before midnight holds none. */
export const CALENDLY_MIN_STEP_MS = 5 * 60_000;

interface TemporalZdt {
  year: number;
  month: number;
  day: number;
}

interface TemporalLike {
  Instant: {
    from: (iso: string) => { toZonedDateTimeISO: (tz: string) => TemporalZdt };
  };
}

interface ZoneFormatters {
  isoDateParts: Intl.DateTimeFormat;
  time: Intl.DateTimeFormat;
  weekdayShort: Intl.DateTimeFormat;
  monthDay: Intl.DateTimeFormat;
  fullDate: Intl.DateTimeFormat;
}

const MAX_CACHED_ZONES = 32;
const zoneFormatterCache = new Map<string, ZoneFormatters>();

export function clearZoneFormatterCacheForTests(): void {
  zoneFormatterCache.clear();
}

function getZoneFormatters(timeZone: string): ZoneFormatters {
  const existing = zoneFormatterCache.get(timeZone);
  if (existing) return existing;

  if (zoneFormatterCache.size >= MAX_CACHED_ZONES) {
    const oldestKey = zoneFormatterCache.keys().next().value;
    if (oldestKey !== undefined) zoneFormatterCache.delete(oldestKey);
  }

  const created: ZoneFormatters = {
    isoDateParts: new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }),
    time: new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
    }),
    weekdayShort: new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
    }),
    monthDay: new Intl.DateTimeFormat('en-US', {
      timeZone,
      month: 'short',
      day: 'numeric',
    }),
    fullDate: new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    }),
  };
  zoneFormatterCache.set(timeZone, created);
  return created;
}

function formatDateKey(instant: Date, timeZone: string, fmt: ZoneFormatters): string {
  const temporal = (globalThis as unknown as { Temporal?: TemporalLike }).Temporal;
  if (temporal?.Instant) {
    try {
      const zdt = temporal.Instant.from(instant.toISOString()).toZonedDateTimeISO(timeZone);
      return `${String(zdt.year).padStart(4, '0')}-${String(zdt.month).padStart(2, '0')}-${String(zdt.day).padStart(2, '0')}`;
    } catch {
      // Fall back to cached Intl.DateTimeFormat parts below.
    }
  }

  const parts = fmt.isoDateParts.formatToParts(instant);
  let year = '2026';
  let month = '01';
  let day = '01';
  for (const part of parts) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
  }
  return `${year}-${month}-${day}`;
}

export function detectVisitorTimeZone(): {
  timeZone: string;
  shortLabel: string;
} {
  let timeZone = 'America/Los_Angeles';
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved) timeZone = resolved;
  } catch {
    timeZone = 'America/Los_Angeles';
  }

  let shortLabel = timeZone.replace(/_/g, ' ');
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short',
    }).formatToParts(new Date());
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value;
    const city = timeZone.split('/').pop()?.replace(/_/g, ' ') ?? timeZone;
    if (tzPart) shortLabel = `${tzPart} (${city})`;
  } catch {
    // Keep readable IANA fallback.
  }
  return { timeZone, shortLabel };
}

export function formatSlotInZone(isoString: string, timeZone: string) {
  const instant = new Date(isoString);
  const fmt = getZoneFormatters(timeZone);
  const dateKey = formatDateKey(instant, timeZone, fmt);

  return {
    dateKey,
    weekdayShort: fmt.weekdayShort.format(instant),
    monthDayLabel: fmt.monthDay.format(instant),
    fullDateLabel: fmt.fullDate.format(instant),
    timeLabel: fmt.time.format(instant),
  };
}

export function groupSlotsByDay(
  slots: CalendlyAvailableSlot[],
  timeZone: string,
): SchedulerDayGroup[] {
  const byDate = new Map<string, SchedulerDayGroup>();
  for (const slot of slots) {
    const fmt = formatSlotInZone(slot.startTime, timeZone);
    let group = byDate.get(fmt.dateKey);
    if (!group) {
      group = {
        dateKey: fmt.dateKey,
        weekdayShort: fmt.weekdayShort,
        monthDayLabel: fmt.monthDayLabel,
        fullDateLabel: fmt.fullDateLabel,
        slots: [],
      };
      byDate.set(fmt.dateKey, group);
    }
    group.slots.push({ ...slot, timeLabel: fmt.timeLabel });
  }
  return [...byDate.values()];
}

const dateKeyAt = (ms: number, timeZone: string) => {
  const fmt = getZoneFormatters(timeZone);
  return formatDateKey(new Date(ms), timeZone, fmt);
};

/** A `YYYY-MM-DD` key moved by whole calendar days. */
const shiftDateKey = (dateKey: string, days: number) =>
  utcDateOnly(new Date(Date.parse(`${dateKey}T00:00:00Z`) + days * DAY_MS));

/** The first minute of calendar day `dateKey` in `timeZone`, found by halving. */
function zonedDayStartMs(dateKey: string, timeZone: string): number {
  // Zones run from UTC-12 to UTC+14, so the day starts inside these 28 hours.
  let before = Date.parse(`${dateKey}T00:00:00Z`) - 15 * HOUR_MS;
  let onOrAfter = before + 28 * HOUR_MS;
  while (onOrAfter - before > 60_000) {
    const mid = before + Math.floor((onOrAfter - before) / 120_000) * 60_000;
    if (dateKeyAt(mid, timeZone) < dateKey) before = mid;
    else onOrAfter = mid;
  }
  return onOrAfter;
}

/**
 * The page `offsetDays` from today: seven whole calendar days where the visitor is.
 * Later pages start at the visitor's midnight, so each day sits on one page with all
 * of its times and the label names exactly the days that page can show.
 */
export function schedulerPage(nowMs: number, timeZone: string, offsetDays: number) {
  const firstDateKey = shiftDateKey(dateKeyAt(nowMs, timeZone), offsetDays);
  const lastDateKey = shiftDateKey(firstDateKey, PAGE_DAYS - 1);
  const startMs =
    offsetDays > 0 ? zonedDayStartMs(firstDateKey, timeZone) : nowMs + FIRST_PAGE_LEAD_MS;
  const utcFmt = getZoneFormatters('UTC');
  const short = (key: string) => utcFmt.monthDay.format(new Date(`${key}T12:00:00Z`));
  return {
    startIso: new Date(startMs).toISOString(),
    endMs: zonedDayStartMs(shiftDateKey(lastDateKey, 1), timeZone),
    lastDateKey,
    label: `${short(firstDateKey)} - ${short(lastDateKey)}`,
  };
}
