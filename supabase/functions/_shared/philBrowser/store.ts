/**
 * The live browser task store over a SERVICE-ROLE client (cell G4). Every read
 * is scoped to the org from the job row, never a payload. Errors carry a table
 * name and a Postgres code, never a row value. Edge / Deno. No `any`, no em
 * dashes.
 *
 * G1 tables (phil_browser_sites, phil_browser_portals, phil_browser_steps) are
 * committed in 20261202010715 and NOT yet applied to production: every call
 * that touches them errors until that migration is applied.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { BrowserTaskStore, DraftSettlement } from './deps.ts';
import { isRecord } from './guards.ts';
import type { BrowserResumeJobInsert } from './resume.ts';
import type { PortalRow, SiteRow, WorkItemRow } from './types.ts';

interface PgError {
  code?: string;
  message?: string;
}

const UNIQUE_VIOLATION = '23505';

/** Upsert options (not columns): skip a (session_id, step_no) already stored. */
const SKIP_STORED_STEPS = { onConflict: 'session_id,step_no', ignoreDuplicates: true } as const;

function fail(table: string, error: PgError): Error {
  return new Error(`${table} write or read failed: ${error.code ?? 'unknown'}`);
}

const text = (v: unknown): string | null => (typeof v === 'string' ? v : null);

function readSite(row: unknown): SiteRow | null {
  if (!isRecord(row) || typeof row.id !== 'string' || typeof row.portal_key !== 'string')
    return null;
  const status = row.status;
  const ceiling = row.mode_ceiling;
  if (status !== 'active' && status !== 'paused' && status !== 'retired') return null;
  if (ceiling !== 'read' && ceiling !== 'draft') return null;
  return {
    id: row.id,
    nonprofit_id: String(row.nonprofit_id ?? ''),
    portal_key: row.portal_key,
    mode_ceiling: ceiling,
    credential_ref: text(row.credential_ref),
    status,
    deleted_at: text(row.deleted_at),
  };
}

function readPortal(row: unknown): PortalRow | null {
  if (!isRecord(row) || typeof row.portal_key !== 'string') return null;
  const { approver_role: role, mode_ceiling: ceiling, terms_review_status: terms } = row;
  if (role !== 'grants_lead' && role !== 'aor') return null;
  if (ceiling !== 'read' && ceiling !== 'draft') return null;
  if (terms !== 'pending' && terms !== 'passed' && terms !== 'failed') return null;
  const domains = Array.isArray(row.domains)
    ? row.domains.filter((d): d is string => typeof d === 'string')
    : [];
  return {
    portal_key: row.portal_key,
    display_name: text(row.display_name) ?? row.portal_key,
    domains,
    approver_role: role,
    mode_ceiling: ceiling,
    terms_review_status: terms,
    deleted_at: text(row.deleted_at),
  };
}

function readWorkItem(row: unknown): WorkItemRow | null {
  if (!isRecord(row) || typeof row.id !== 'string') return null;
  return {
    id: row.id,
    nonprofit_id: String(row.nonprofit_id ?? ''),
    status: String(row.status ?? ''),
    draft_action: isRecord(row.draft_action) ? row.draft_action : null,
    approved_by: text(row.approved_by),
    approved_at: text(row.approved_at),
    approval_route: isRecord(row.approval_route) ? row.approval_route : null,
    decided_out_of_route: row.decided_out_of_route === true,
  };
}

export function createBrowserTaskStore(db: SupabaseClient): BrowserTaskStore {
  return {
    async loadSite(nonprofitId, siteId) {
      const { data, error } = await db
        .from('phil_browser_sites')
        .select('id, nonprofit_id, portal_key, mode_ceiling, credential_ref, status, deleted_at')
        .eq('id', siteId)
        .eq('nonprofit_id', nonprofitId)
        .maybeSingle();
      if (error) throw fail('phil_browser_sites', error);
      return readSite(data);
    },

    async loadPortal(portalKey) {
      const { data, error } = await db
        .from('phil_browser_portals')
        .select(
          'portal_key, display_name, domains, approver_role, mode_ceiling, terms_review_status, deleted_at',
        )
        .eq('portal_key', portalKey)
        .maybeSingle();
      if (error) throw fail('phil_browser_portals', error);
      return readPortal(data);
    },

    async loadWorkItem(nonprofitId, id) {
      const { data, error } = await db
        .from('phil_work_items')
        .select(
          'id, nonprofit_id, status, draft_action, approved_by, approved_at, approval_route, decided_out_of_route',
        )
        .eq('id', id)
        .eq('nonprofit_id', nonprofitId)
        .maybeSingle();
      if (error) throw fail('phil_work_items', error);
      return readWorkItem(data);
    },

    async insertWorkItem(row) {
      const { error } = await db.from('phil_work_items').insert(row);
      if (!error) return 'created';
      if (error.code === UNIQUE_VIOLATION) return 'exists';
      throw fail('phil_work_items', error);
    },

    async markDraftExecuted(nonprofitId, id, executedAt, note) {
      const { error } = await db
        .from('phil_work_items')
        .update({ status: 'executed', executed_at: executedAt, resolution_note: note })
        .eq('id', id)
        .eq('nonprofit_id', nonprofitId)
        .eq('status', 'approved');
      if (error) throw fail('phil_work_items', error);
    },

    async insertSteps(rows) {
      // ON CONFLICT DO NOTHING: needs only INSERT, which is all service_role holds
      // on this append-only table. A retried write never rewrites a stored step.
      const { error } = await db.from('phil_browser_steps').upsert(rows, SKIP_STORED_STEPS);
      if (error) throw fail('phil_browser_steps', error);
      return rows.length;
    },

    async recordDraftAction(row) {
      const inserted = await db.from('governed_actions').insert(row).select('id, status').single();
      if (!inserted.error && isRecord(inserted.data)) {
        return { id: String(inserted.data.id), status: String(inserted.data.status) };
      }
      if (inserted.error?.code !== UNIQUE_VIOLATION)
        throw fail('governed_actions', inserted.error ?? {});
      const { data, error } = await db
        .from('governed_actions')
        .select('id, status')
        .eq('nonprofit_id', row.nonprofit_id)
        .eq('idempotency_key', row.idempotency_key)
        .maybeSingle();
      if (error || !isRecord(data)) throw fail('governed_actions', error ?? {});
      return { id: String(data.id), status: String(data.status) };
    },

    async settleDraftAction(id, settlement: DraftSettlement) {
      const values =
        settlement.status === 'executed'
          ? {
              status: 'executed',
              executed_at: settlement.executedAt,
              receipt_hash: settlement.receiptHash,
              remote_reference_id: settlement.remoteReferenceId,
              remote_acknowledgement: settlement.acknowledgement,
            }
          : { status: 'failed', remote_acknowledgement: { failure: settlement.reason } };
      const { error } = await db
        .from('governed_actions')
        .update(values)
        .eq('id', id)
        .eq('status', 'approved');
      if (error) throw fail('governed_actions', error);
    },

    async insertMemoryCandidates(rows) {
      let written = 0;
      for (const row of rows) {
        const { error } = await db.from('phil_memory_entries').insert(row);
        if (!error) written += 1;
        else if (error.code !== UNIQUE_VIOLATION) throw fail('phil_memory_entries', error);
      }
      return written;
    },

    async insertNotice(nonprofitId, notice) {
      const { data, error } = await db
        .from('phil_notifications')
        .insert({
          nonprofit_id: nonprofitId,
          user_id: notice.userId,
          source_kind: notice.sourceKind,
          source_id: notice.sourceId.slice(0, 200),
          dedupe_key: notice.dedupeKey,
          title: notice.title,
          body: notice.body,
          urgency: notice.urgency,
          link_path: notice.linkPath,
        })
        .select('id')
        .single();
      if (!error) return isRecord(data) ? text(data.id) : null;
      if (error.code !== UNIQUE_VIOLATION) return null;
      const existing = await db
        .from('phil_notifications')
        .select('id')
        .eq('nonprofit_id', nonprofitId)
        .eq('user_id', notice.userId)
        .eq('dedupe_key', notice.dedupeKey)
        .maybeSingle();
      return isRecord(existing.data) ? text(existing.data.id) : null;
    },
  };
}

/** Queue the resume job for an approved draft (resume.ts). Idempotent per work item. */
export async function enqueueBrowserResume(
  db: SupabaseClient,
  job: BrowserResumeJobInsert,
): Promise<'queued' | 'duplicate' | 'failed'> {
  const { error } = await db.from('phil_jobs').insert(job);
  if (error?.code === UNIQUE_VIOLATION) return 'duplicate';
  return error ? 'failed' : 'queued';
}
