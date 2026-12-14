/**
 * Five-field cron matching for widget task schedules (Edge / Deno runtime).
 *
 * The grammar is the one `cronIssue()` in `_shared/widgets/descriptorV1.ts`
 * accepts: minute, hour, day of month, month, day of week, each a list of `*`,
 * `n`, `a-b`, `*` + `/s` or `a-b/s`. Day of month and day of week follow the
 * classic rule: when both are restricted, either one matching is enough. Day of
 * week 7 is Sunday, like 0.
 *
 * TIME ZONE. A schedule is read on the wall clock of an IANA zone (the org's,
 * see `resolveScheduleTimezone` in schedule.ts), so `0 7 * * 1-5` means 7 am
 * where the team is, in summer and in winter. Callers that pass no zone get
 * UTC. Across a DST change: a wall minute the clock skips (spring forward) does
 * not fire that day, and a wall minute the clock repeats (fall back) fires once,
 * on its first occurrence.
 *
 * Pure, no I/O. No `any`, no em dashes.
 */

const RANGES: ReadonlyArray<readonly [number, number]> = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 7],
];

export interface ParsedCron {
  minute: ReadonlySet<number>;
  hour: ReadonlySet<number>;
  dayOfMonth: ReadonlySet<number>;
  month: ReadonlySet<number>;
  dayOfWeek: ReadonlySet<number>;
  dayOfMonthStar: boolean;
  dayOfWeekStar: boolean;
}

function parseField(field: string, min: number, max: number): Set<number> | null {
  const out = new Set<number>();
  for (const part of field.split(',')) {
    const [rangeText, stepText] = part.split('/');
    const step = stepText === undefined ? 1 : Number(stepText);
    if (!Number.isInteger(step) || step < 1) return null;
    let lo = min;
    let hi = max;
    if (rangeText !== '*') {
      const [a, b] = rangeText.split('-');
      lo = Number(a);
      hi = b === undefined ? (stepText === undefined ? lo : max) : Number(b);
    }
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < min || hi > max || lo > hi) {
      return null;
    }
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  return out;
}

/** Null when the expression is not five valid fields. */
export function parseCron(expr: string): ParsedCron | null {
  const fields = expr.trim().split(/\s+/);
  if (fields.length !== 5) return null;
  const sets: Set<number>[] = [];
  for (let i = 0; i < 5; i += 1) {
    const set = parseField(fields[i], RANGES[i][0], RANGES[i][1]);
    if (!set) return null;
    sets.push(set);
  }
  if (sets[4].has(7)) sets[4].add(0);
  return {
    minute: sets[0],
    hour: sets[1],
    dayOfMonth: sets[2],
    month: sets[3],
    dayOfWeek: sets[4],
    dayOfMonthStar: fields[2].startsWith('*'),
    dayOfWeekStar: fields[4].startsWith('*'),
  };
}

interface WallClock {
  minute: number;
  hour: number;
  day: number;
  month: number;
  weekday: number;
}

const WEEKDAYS: Readonly<Record<string, number>> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = FORMATTERS.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      weekday: 'short',
      hourCycle: 'h23',
    });
    FORMATTERS.set(timeZone, f);
  }
  return f;
}

/** True when `timeZone` is a zone this runtime can resolve. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    formatterFor(timeZone);
    return true;
  } catch {
    return false;
  }
}

function wallClock(at: Date, timeZone: string): WallClock & { year: number } {
  if (timeZone === 'UTC') {
    return {
      year: at.getUTCFullYear(),
      minute: at.getUTCMinutes(),
      hour: at.getUTCHours(),
      day: at.getUTCDate(),
      month: at.getUTCMonth() + 1,
      weekday: at.getUTCDay(),
    };
  }
  const parts: Record<string, string> = {};
  for (const p of formatterFor(timeZone).formatToParts(at)) parts[p.type] = p.value;
  return {
    year: Number(parts.year),
    minute: Number(parts.minute),
    hour: Number(parts.hour) % 24,
    day: Number(parts.day),
    month: Number(parts.month),
    weekday: WEEKDAYS[parts.weekday] ?? 0,
  };
}

/** Minutes the zone's wall clock is ahead of UTC at `at`. */
function offsetMinutes(at: Date, timeZone: string): number {
  const w = wallClock(at, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
  return Math.round((asUtc - floorToMinute(at).getTime()) / 60_000);
}

/**
 * True when `at` is the second pass over a wall minute the clock repeated
 * (fall back). Looks back three hours, which covers every real DST shift.
 */
function isRepeatedWallMinute(at: Date, timeZone: string): boolean {
  if (timeZone === 'UTC') return false;
  const now = offsetMinutes(at, timeZone);
  const before = offsetMinutes(new Date(at.getTime() - 3 * 3_600_000), timeZone);
  if (now >= before) return false;
  const earlier = new Date(at.getTime() - (before - now) * 60_000);
  const a = wallClock(at, timeZone);
  const b = wallClock(earlier, timeZone);
  return a.hour === b.hour && a.minute === b.minute && a.day === b.day;
}

export function cronMatchesParsed(cron: ParsedCron, at: Date, timeZone = 'UTC'): boolean {
  const w = wallClock(at, timeZone);
  if (!cron.minute.has(w.minute)) return false;
  if (!cron.hour.has(w.hour)) return false;
  if (!cron.month.has(w.month)) return false;
  const dom = cron.dayOfMonth.has(w.day);
  const dow = cron.dayOfWeek.has(w.weekday);
  let day: boolean;
  if (cron.dayOfMonthStar && cron.dayOfWeekStar) day = true;
  else if (cron.dayOfMonthStar) day = dow;
  else if (cron.dayOfWeekStar) day = dom;
  else day = dom || dow;
  return day && !isRepeatedWallMinute(at, timeZone);
}

/** False for an invalid expression or a zone this runtime cannot resolve. */
export function cronMatches(expr: string, at: Date, timeZone = 'UTC'): boolean {
  const cron = parseCron(expr);
  return cron !== null && isValidTimeZone(timeZone) && cronMatchesParsed(cron, at, timeZone);
}

/** `at` rounded down to its UTC minute. */
export function floorToMinute(at: Date): Date {
  const d = new Date(at.getTime());
  d.setUTCSeconds(0, 0);
  return d;
}

/**
 * The first minute strictly after `after` that matches on `timeZone`'s wall
 * clock, looking no further than `horizonMinutes`. Null when nothing matches
 * inside the horizon, or the zone cannot be resolved.
 */
export function nextFireAfter(
  expr: string,
  after: Date,
  horizonMinutes: number,
  timeZone = 'UTC',
): Date | null {
  const cron = parseCron(expr);
  if (!cron || !isValidTimeZone(timeZone)) return null;
  const start = floorToMinute(after).getTime();
  for (let i = 1; i <= horizonMinutes; i += 1) {
    const at = new Date(start + i * 60_000);
    if (cronMatchesParsed(cron, at, timeZone)) return at;
  }
  return null;
}
