import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { api } from '../client';
import { readAuditEvents, type AuditEvent, type AuditEventInsert } from './grantAuditEvents.types';

/**
 * Data module for grant audit events (`grant_audit_events`).
 *
 * Reads and writes go direct through the user-session client under RLS (org
 * membership scoped). There is NO service-role path here: every operation runs as
 * the signed-in user, so the table's two RLS policies (append-only: select and
 * insert, both gated by nonprofit_team membership) are the authority. Nothing in
 * this module reads tier, payment, or partnership; the log carries no donor or PII.
 */

export type { AuditEvent, AuditEventInsert };

export interface GrantAuditEventsResult {
  data: AuditEvent[];
  error: { message: string } | null;
}

export interface GrantAuditEventsWriteResult {
  error: { message: string } | null;
}

const TABLE = 'grant_audit_events';

type AuditRow = Database['public']['Tables']['grant_audit_events']['Insert'];

const AUDIT_COLUMNS =
  'id, application_id, nonprofit_id, event_type, summary, actor_id, detail, order_index, created_at';

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

function client(): SupabaseClient<Database> {
  return api.supabase as SupabaseClient<Database>;
}

/**
 * Audit events for one application, ordered by `created_at descending` then
 * `order_index descending` so the feed is newest-first AT THE SOURCE (the panel
 * does not re-sort). Read under RLS, org-membership scoped. Rows are normalized
 * through the tolerant reader so a drifted or malformed row is dropped rather than
 * surfaced. Empty when signed out or no application id.
 */
export async function listAuditEventsForApplication(
  applicationId: string,
): Promise<GrantAuditEventsResult> {
  const userId = await currentUserId();
  if (!userId || !applicationId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(AUDIT_COLUMNS)
    .eq('application_id', applicationId)
    .order('created_at', { ascending: false })
    .order('order_index', { ascending: false });
  return { data: readAuditEvents(res.data), error: res.error };
}

/**
 * Audit events across every application in one organization, ordered by
 * `created_at descending` then `order_index descending` so the org feed is
 * newest-first AT THE SOURCE (the component does not re-sort). Read under RLS: the
 * select policy already scopes to `nonprofit_team` membership, so the
 * `.eq('nonprofit_id', ...)` filter is an intra-tenant narrowing, not the security
 * boundary. Rows are normalized through the tolerant reader so a drifted or
 * malformed row is dropped rather than surfaced. Empty when signed out or no id.
 */
export async function listAuditEventsForOrg(nonprofitId: string): Promise<GrantAuditEventsResult> {
  const userId = await currentUserId();
  if (!userId || !nonprofitId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(AUDIT_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .order('created_at', { ascending: false })
    .order('order_index', { ascending: false });
  return { data: readAuditEvents(res.data), error: res.error };
}

/**
 * Append one audit event under the user session (RLS insert policy). The log is
 * append-only, so there is no update or delete counterpart. No-op (returns
 * `{ error: null }`) when signed out.
 */
export async function recordAuditEvent(
  row: AuditEventInsert,
): Promise<GrantAuditEventsWriteResult> {
  return recordAuditEvents([row]);
}

/**
 * Append a batch of audit events under the user session (RLS insert policy). No-op
 * (returns `{ error: null }`) when signed out, and a no-op that SKIPS the network
 * call entirely when the batch is empty.
 */
export async function recordAuditEvents(
  rows: AuditEventInsert[],
): Promise<GrantAuditEventsWriteResult> {
  if (rows.length === 0) return { error: null };
  const userId = await currentUserId();
  if (!userId) return { error: null };
  const insertRows: AuditRow[] = rows.map((row) => ({
    ...row,
    detail: (row.detail ?? null) as AuditRow['detail'],
  }));
  const res = await client().from(TABLE).insert(insertRows);
  return { error: res.error };
}

export const grantAuditEventsApi = {
  listForApplication: listAuditEventsForApplication,
  listForOrg: listAuditEventsForOrg,
  recordEvent: recordAuditEvent,
  recordEvents: recordAuditEvents,
};
