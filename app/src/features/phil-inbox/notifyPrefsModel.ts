import { isValidIanaTimezone, type PhilNotifyPrefs } from '@api';

/**
 * Pure formatting and validation helpers for Phil notification preferences
 * (`public.phil_notify_prefs`). Every rule mirrors the CHECK constraints in
 * `20261012121554_phil_notifications.sql`.
 */

export const DAILY_CAP_MAX = 20;

const FALLBACK_TIMEZONES: readonly string[] = [
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Phoenix',
  'America/Anchorage',
  'Pacific/Honolulu',
  'UTC',
];

/** 1320 -> "22:00", the HH:mm value TimePicker reads and writes. */
export function minutesToClock(minutes: number): string {
  const clamped = Math.min(Math.max(Math.round(minutes), 0), 1439);
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

/** "08:00" -> 480. Returns null when not a valid 24-hour HH:MM string. */
export function clockToMinutes(clock: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(clock.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours > 23 || mins > 59) return null;
  return hours * 60 + mins;
}

/** Human-readable summary of the local quiet window; equal endpoints mean none. */
export function quietWindowSummary(
  prefs: Pick<PhilNotifyPrefs, 'quietStartMinute' | 'quietEndMinute'>,
): string {
  if (prefs.quietStartMinute === prefs.quietEndMinute) {
    return 'No quiet hours';
  }
  return `Quiet from ${minutesToClock(prefs.quietStartMinute)} to ${minutesToClock(prefs.quietEndMinute)}`;
}

export function isIanaTimezone(timezone: string): boolean {
  return isValidIanaTimezone(timezone);
}

/** Resolves the browser's IANA timezone and validates it against `Intl.DateTimeFormat`. */
export function detectBrowserTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof resolved === 'string' && isIanaTimezone(resolved)) {
      return resolved;
    }
  } catch {
    // Fall back when Intl timezone resolution is unavailable.
  }
  return 'America/Los_Angeles';
}

/** Known IANA timezones from the runtime, falling back to core US zones + UTC. */
export function browserTimezones(): string[] {
  const intlWithSupported = Intl as unknown as {
    supportedValuesOf?: (key: string) => string[];
  };
  try {
    if (typeof intlWithSupported.supportedValuesOf === 'function') {
      const values = intlWithSupported.supportedValuesOf('timeZone').filter(isIanaTimezone);
      if (values.length > 0) return values;
    }
  } catch {
    // Fall back to static list below.
  }
  return [...FALLBACK_TIMEZONES];
}

/**
 * Deduplicated valid IANA timezone list that always includes `current`, the
 * detected browser timezone, and `UTC` so a saved zone is never silently lost.
 */
export function timezoneOptions(
  current: string,
  known: readonly string[] = browserTimezones(),
): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  const push = (zone: string) => {
    if (isIanaTimezone(zone) && !seen.has(zone)) {
      seen.add(zone);
      ordered.push(zone);
    }
  };
  push(current);
  push(detectBrowserTimezone());
  for (const zone of FALLBACK_TIMEZONES) push(zone);
  for (const zone of known) push(zone);
  return ordered;
}

/** First constraint problem with `prefs`, or null when valid for persistence. */
export function validateNotifyPrefs(prefs: PhilNotifyPrefs): string | null {
  if (!Number.isInteger(prefs.dailyCap) || prefs.dailyCap < 0 || prefs.dailyCap > DAILY_CAP_MAX) {
    return `The daily delivery cap must be a whole number from 0 to ${DAILY_CAP_MAX}.`;
  }
  for (const minute of [prefs.quietStartMinute, prefs.quietEndMinute]) {
    if (!Number.isInteger(minute) || minute < 0 || minute > 1439) {
      return 'Quiet hours must use valid 24-hour times between 00:00 and 23:59.';
    }
  }
  if (!isIanaTimezone(prefs.timezone)) {
    return 'Choose a valid IANA timezone from the list.';
  }
  return null;
}
