/**
 * Notifications: the reads and writes, over a SERVICE-ROLE client (Edge / Deno).
 * Phil always-on program, track C2. The rules are in notifyPolicy.ts.
 *
 * Tables (20261012121554_phil_notifications.sql): `phil_notifications`, one row
 * per notice per person, unique on (nonprofit_id, user_id, dedupe_key), with a
 * per-channel `delivery` record the server alone writes; `phil_notify_prefs`,
 * one row per person per org, absent until they change something. Every read
 * is scoped to the org and person from the job row, never a payload.
 *
 * The daily cap counts external sends in the last 24 hours (a rolling day), not
 * a calendar day, so it needs no timezone arithmetic in SQL and a person who
 * changes timezone cannot be texted twice in one evening. No `any`, no em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { NoticeChannel, NoticeUrgency, RunNotice } from './notifyPolicy.ts';

export const PHIL_NOTIFY_KIND = 'phil_notify' as const;

export interface NotifyScope {
  nonprofitId: string;
  userId: string;
}

export interface StoredNotice {
  id: string;
  nonprofitId: string;
  userId: string;
  title: string;
  body: string;
  urgency: NoticeUrgency;
  linkPath: string;
  delivery: Record<string, unknown>;
}

function rec(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function idOf(value: unknown): string | null {
  const id = rec(value).id;
  return typeof id === 'string' ? id : null;
}

function urgencyOf(value: unknown): NoticeUrgency {
  return value === 'urgent' || value === 'action' ? value : 'info';
}

/** Write a notice for one person. Returns its id (the existing one on a repeat), or null. */
export async function insertNotice(
  client: SupabaseClient,
  target: NotifyScope & { sourceKind: 'task_run' | 'system'; sourceId: string },
  notice: RunNotice,
): Promise<string | null> {
  const { data, error } = await client
    .from('phil_notifications')
    .insert({
      nonprofit_id: target.nonprofitId,
      user_id: target.userId,
      source_kind: target.sourceKind,
      source_id: target.sourceId.slice(0, 200),
      dedupe_key: notice.dedupeKey,
      title: notice.title,
      body: notice.body,
      urgency: notice.urgency,
      link_path: notice.linkPath,
    })
    .select('id')
    .single();
  if (!error) return idOf(data);
  if (error.code !== '23505') return null;
  const existing = await client
    .from('phil_notifications')
    .select('id')
    .eq('nonprofit_id', target.nonprofitId)
    .eq('user_id', target.userId)
    .eq('dedupe_key', notice.dedupeKey)
    .maybeSingle();
  return idOf(existing.data);
}

/** One notice, only when it belongs to this org and person. Throws on a failed read. */
export async function loadNotice(
  client: SupabaseClient,
  id: string,
  scope: NotifyScope,
): Promise<StoredNotice | null> {
  const { data, error } = await client
    .from('phil_notifications')
    .select('id, nonprofit_id, user_id, title, body, urgency, link_path, delivery')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw new Error(`phil_notifications read failed: ${error.message}`);
  const row = rec(data);
  if (row.nonprofit_id !== scope.nonprofitId || row.user_id !== scope.userId) return null;
  return {
    id,
    nonprofitId: scope.nonprofitId,
    userId: scope.userId,
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    urgency: urgencyOf(row.urgency),
    linkPath: typeof row.link_path === 'string' ? row.link_path : '/dashboard?tab=home',
    delivery: rec(row.delivery),
  };
}

const PREF_COLUMNS =
  'inbox_enabled, sms_enabled, email_enabled, quiet_start_minute, quiet_end_minute, timezone, daily_cap';

/** The person's prefs row for this org, or null when they never set one. Throws on a failed read. */
export async function loadPrefsRow(
  client: SupabaseClient,
  scope: NotifyScope,
): Promise<Record<string, unknown> | null> {
  const { data, error } = await client
    .from('phil_notify_prefs')
    .select(PREF_COLUMNS)
    .eq('nonprofit_id', scope.nonprofitId)
    .eq('user_id', scope.userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw new Error(`phil_notify_prefs read failed: ${error.message}`);
  return data ? rec(data) : null;
}

/** External sends (text or email) to this person in this org in the last 24 hours. */
export async function externalSendsLastDay(
  client: SupabaseClient,
  scope: NotifyScope,
  now: Date,
): Promise<number> {
  const since = new Date(now.getTime() - 24 * 60 * 60_000).toISOString();
  const { data, error } = await client
    .from('phil_notifications')
    .select('delivery')
    .eq('nonprofit_id', scope.nonprofitId)
    .eq('user_id', scope.userId)
    .gte('created_at', since)
    .limit(200);
  if (error) throw new Error(`phil_notifications count failed: ${error.message}`);
  let sent = 0;
  for (const row of Array.isArray(data) ? data : []) {
    const delivery = rec(rec(row).delivery);
    if (rec(delivery.sms).status === 'sent' || rec(delivery.imessage).status === 'sent') {
      sent += 1;
    }
    if (rec(delivery.email).status === 'sent') sent += 1;
  }
  return sent;
}

export type DeliveryStatus = 'sent' | 'skipped' | 'failed' | 'deferred';

/** Record one channel's outcome on the notice, keeping the others. Throws on a failed write. */
export async function recordDelivery(
  client: SupabaseClient,
  notice: StoredNotice,
  channel: Exclude<NoticeChannel, 'inbox'>,
  outcome: { status: DeliveryStatus; reason?: string; at: Date },
): Promise<void> {
  const next = {
    ...notice.delivery,
    [channel]: {
      status: outcome.status,
      at: outcome.at.toISOString(),
      ...(outcome.reason ? { reason: outcome.reason.slice(0, 120) } : {}),
    },
  };
  const { error } = await client
    .from('phil_notifications')
    .update({ delivery: next })
    .eq('id', notice.id);
  if (error) throw new Error(`delivery write failed: ${error.message}`);
  notice.delivery = next;
}

/** The person's email address, or null. Throws on a failed read. */
export async function loadEmail(client: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await client
    .from('profiles')
    .select('email')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error(`profiles read failed: ${error.message}`);
  const email = rec(data).email;
  return typeof email === 'string' && email.includes('@') ? email.trim() : null;
}

/** Queue delivery for a notice at `runAfter` (quiet hours push it forward). */
export async function enqueueNotify(
  client: SupabaseClient,
  scope: NotifyScope,
  noticeId: string,
  runAfter: Date,
): Promise<'queued' | 'duplicate' | 'failed'> {
  const minute = new Date(Math.floor(runAfter.getTime() / 60_000) * 60_000).toISOString();
  const { error } = await client.from('phil_jobs').insert({
    nonprofit_id: scope.nonprofitId,
    user_id: scope.userId,
    job_type: PHIL_NOTIFY_KIND,
    status: 'pending',
    lane: 'worker',
    payload: { notificationId: noticeId },
    idempotency_key: `notify:${noticeId}:${minute}`,
    run_after: minute,
  });
  if (error?.code === '23505') return 'duplicate';
  return error ? 'failed' : 'queued';
}
