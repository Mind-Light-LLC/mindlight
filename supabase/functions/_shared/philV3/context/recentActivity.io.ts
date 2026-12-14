/**
 * Read "since you were last here" for one turn (CE1). Edge / Deno runtime.
 *
 * Four reads, concurrent and each fail-soft, all with the service-role client
 * behind the phil ingress membership gate (2026-10-19 decisions A and B),
 * and every one filtered explicitly by the gated org id:
 *   - the Trail, through `trail_list_for_org` (service_role only), newest first,
 *     kept when it happened after the anchor; payloads go through the PII
 *     allowlist in `trailItem` before any text is built;
 *   - open promises Phil made TO THIS USER (`phil_promises`, status open);
 *   - task runs queued or running in the org (`phil_jobs`, job_type task_run;
 *     `task_runs` only ever holds finished runs);
 *   - this user's unread inbox notices (`phil_notifications`, read_at null).
 * A failed read contributes nothing; the turn never fails for this block.
 * Trail events about records the asker may not see (gifts, transactions) are
 * dropped before any text is built (packages/access, bounds finding F1).
 * Schema attested in the cell's schema-attestation.md.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  buildRecentActivity,
  EMPTY_RECENT_ACTIVITY,
  noticeItem,
  type NoticeRow,
  promiseItem,
  type PromiseRow,
  RECENT_ACTIVITY_LIMITS,
  type RecentActivity,
  type RecentItem,
  runItem,
  type RunRow,
  trailItem,
  type TrailRow,
} from './recentActivity.ts';
import { sinceLastHere } from './sinceAnchor.ts';
import { kindForTrailEvent, type RecordAccess, visible } from '../access/recordKinds.ts';

export interface RecentActivityScope {
  nonprofitId: string;
  userId: string;
  now?: Date;
  /**
   * The asker's record access. A Trail event about records they may not see
   * (a gift, a transaction) is left out entirely, never summarized or cited.
   * Absent means no narrowing.
   */
  recordAccess?: RecordAccess;
}

async function settle<T>(read: () => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  try {
    const { data, error } = await read();
    return !error && Array.isArray(data) ? (data as T[]) : [];
  } catch {
    return [];
  }
}

export async function loadRecentActivity(
  db: SupabaseClient,
  scope: RecentActivityScope,
): Promise<RecentActivity> {
  const now = scope.now ?? new Date();
  if (!scope.nonprofitId || !scope.userId) return EMPTY_RECENT_ACTIVITY;
  try {
    const since = await sinceLastHere(db, { ...scope, now });
    const limit = RECENT_ACTIVITY_LIMITS.readLimit;
    const [trail, promises, runs, notices] = await Promise.all([
      settle<TrailRow>(() =>
        db.rpc('trail_list_for_org', {
          p_nonprofit_id: scope.nonprofitId,
          p_before: null,
          p_limit: limit,
        }),
      ),
      settle<PromiseRow>(() =>
        db
          .from('phil_promises')
          .select('id, statement, due_at, created_at')
          .eq('nonprofit_id', scope.nonprofitId)
          .eq('user_id', scope.userId)
          .eq('status', 'open')
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .limit(limit),
      ),
      settle<RunRow>(() =>
        db
          .from('phil_jobs')
          .select('id, status, payload, created_at, started_at')
          .eq('nonprofit_id', scope.nonprofitId)
          .eq('job_type', 'task_run')
          .in('status', ['pending', 'processing'])
          .order('created_at', { ascending: false })
          .limit(limit),
      ),
      settle<NoticeRow>(() =>
        db
          .from('phil_notifications')
          .select('id, title, urgency, created_at')
          .eq('nonprofit_id', scope.nonprofitId)
          .eq('user_id', scope.userId)
          .is('read_at', null)
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .limit(limit),
      ),
    ]);
    const after = since.getTime();
    const items: RecentItem[] = [
      ...trail
        .filter((row) => Date.parse(row.occurred_at) > after)
        .filter(
          (row) =>
            !scope.recordAccess || visible(scope.recordAccess, kindForTrailEvent(row.event_type)),
        )
        .map((row) => trailItem(row, scope.userId))
        .filter((item): item is RecentItem => item !== null),
      ...promises.map(promiseItem),
      ...runs.map(runItem),
      ...notices.map(noticeItem),
    ];
    return buildRecentActivity(items, { nonprofitId: scope.nonprofitId, since, now });
  } catch {
    return EMPTY_RECENT_ACTIVITY;
  }
}
