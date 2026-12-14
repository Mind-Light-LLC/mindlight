/**
 * Which wall clock a widget task schedule is read on (Edge / Deno runtime).
 *
 * WHY. Starter schedules are written as local business hours (`0 7 * * 1-5` is
 * "each weekday morning"). Read in UTC that is midnight Pacific, so the zone is
 * part of the schedule, not a display detail.
 *
 * WHERE THE ZONE LIVES. `nonprofits` has no timezone column today, so the zone
 * is the acting person's `phil_notify_prefs.timezone` for that org (the person
 * the run acts for, see `actingUserOf`; the column is CHECKed to an IANA name
 * by 20261012121554), else America/Los_Angeles, the same default the notify
 * policy uses. A failed or unknown read falls back to the default rather than
 * stopping the chain: a run at the default hour beats no run at all. A failed
 * read is logged with its reason (RV3), so a fallback is never silent.
 *
 * No `any`, no em dashes.
 */

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { isValidTimeZone } from './cron.ts';
import type { TaskTimezoneSource } from './types.ts';

export const DEFAULT_SCHEDULE_TIMEZONE = 'America/Los_Angeles';

/** A stored zone when it resolves, else the default. */
export function resolveScheduleTimezone(stored: string | null | undefined): string {
  const tz = typeof stored === 'string' ? stored.trim() : '';
  return tz.length > 0 && isValidTimeZone(tz) ? tz : DEFAULT_SCHEDULE_TIMEZONE;
}

export function createScheduleTimezoneSource(db: SupabaseClient): TaskTimezoneSource {
  return {
    async scheduleTimezone(nonprofitId, userId) {
      try {
        const { data, error } = await db
          .from('phil_notify_prefs')
          .select('timezone')
          .eq('nonprofit_id', nonprofitId)
          .eq('user_id', userId)
          .is('deleted_at', null)
          .maybeSingle();
        if (error) {
          console.error('[task-schedule] zone read failed', { nonprofitId, reason: error.message });
          return null;
        }
        if (!data) return null;
        const tz = (data as Record<string, unknown>).timezone;
        return typeof tz === 'string' ? tz : null;
      } catch (err) {
        console.error('[task-schedule] zone read failed', {
          nonprofitId,
          reason: err instanceof Error ? err.message : String(err),
        });
        return null;
      }
    },
  };
}
