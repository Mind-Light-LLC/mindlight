/**
 * Where "since you were last here" starts (CE1).
 *
 * The asking user's previous completed turn in this organization, from
 * `phil_turns` (written by phil/lib/turnSink.ts at the END of a turn, so the
 * latest row is the previous turn, never the one in flight). With no previous
 * turn, or on any read failure, `RECENT_ACTIVITY_LIMITS.fallbackWindowDays`
 * back from `now`.
 *
 * One small function on purpose: when every channel shares one conversation
 * record (phil_thread_messages, the phil-one-thread program), swap this body to
 * read the user's previous assistant message there. Nothing else changes.
 *
 * Reads with the service-role client behind the phil ingress membership
 * gate (2026-10-19 decision A), filtered explicitly by org AND user.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { RECENT_ACTIVITY_LIMITS } from './recentActivity.ts';

export interface AnchorScope {
  nonprofitId: string;
  userId: string;
  now: Date;
}

export function fallbackAnchor(now: Date): Date {
  return new Date(now.getTime() - RECENT_ACTIVITY_LIMITS.fallbackWindowDays * 86_400_000);
}

export async function sinceLastHere(db: SupabaseClient, scope: AnchorScope): Promise<Date> {
  const fallback = fallbackAnchor(scope.now);
  if (!scope.nonprofitId || !scope.userId) return fallback;
  try {
    const { data, error } = await db
      .from('phil_turns')
      .select('created_at')
      .eq('nonprofit_id', scope.nonprofitId)
      .eq('user_id', scope.userId)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error || !Array.isArray(data) || data.length === 0) return fallback;
    const at = Date.parse(String((data[0] as { created_at?: unknown }).created_at ?? ''));
    // A previous turn older than the fallback window still reaches back only that far.
    return Number.isFinite(at) && at > fallback.getTime() ? new Date(at) : fallback;
  } catch {
    return fallback;
  }
}
