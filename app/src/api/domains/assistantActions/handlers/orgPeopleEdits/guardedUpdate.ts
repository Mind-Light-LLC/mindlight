import api from '@api/client';
import type { AssistantActionResult } from '../../../assistantActionsTypes';
import { readStoredFrom, staleEditRefusal, STALE_REFUSAL, type FromScalar } from './staleFrom';

/**
 * The one write path behind Phil's Organization and people edits.
 *
 *   1. Refuse unless the work item was approved. `executeImmediately` is set
 *      only by `assistantActions.executeWorkItem` after the server
 *      `work-item-approve` gate; `execute()` strips it from any untrusted payload.
 *   2. Read the row, scoped to the caller's organization. Another org's row reads
 *      as not found.
 *   3. Refuse a stale approval: an edited field moved since Phil staged it.
 *   4. Optional `authorize(row)`: the caller's hand-edit right for this record,
 *      computed by Postgres (the same predicate the table's row policy uses).
 *   5. UPDATE under the approver's own session (row policies apply), constrained
 *      to the row id and org, and to each edited field still holding the value
 *      the approver saw (compare-and-set). Zero rows updated is never success:
 *      a re-read says whether it moved (stale) or the policy refused (permission).
 *
 * No service role, no `any`, no em dashes.
 */

export type DbResult = { data: unknown; error: { message: string } | null };

export interface UpdateQuery extends PromiseLike<DbResult> {
  eq(column: string, value: string | number | boolean): UpdateQuery;
  is(column: string, value: null): UpdateQuery;
  select(columns: string): UpdateQuery;
}

interface ReadQuery {
  eq(column: string, value: string): ReadQuery;
  maybeSingle(): PromiseLike<DbResult>;
}

export interface EditClient {
  from(table: string): {
    select(columns: string): ReadQuery;
    update(values: Record<string, unknown>): UpdateQuery;
  };
}

export const editClient = (): EditClient => api.supabase as unknown as EditClient;

export const NOT_APPROVED =
  'This edit runs only after it is approved from the approval card, so nothing was changed.';

export interface GuardedUpdateSpec {
  table: string;
  /** The row id; for the organization record this is the org id itself. */
  rowId: string;
  /** True when the row IS the organization (`nonprofits`, matched by id). */
  isOrgRow: boolean;
  /** Columns to read: every edited column plus whatever `authorize` needs. */
  readColumns: readonly string[];
  /** Edited arg key -> column. Keys present in `patch` are compared for staleness. */
  columns: Readonly<Record<string, string>>;
  /** Column -> new value. Built by the tool handler from validated input. */
  patch: Record<string, unknown>;
  /** Extra columns written alongside (for example `completed_at`); never compared. */
  extra?: Record<string, unknown>;
  notFound: string;
  denied: string;
  success: string;
  authorize?: (row: Record<string, unknown>) => Promise<string | null>;
}

function asRow(data: unknown): Record<string, unknown> | null {
  return data && typeof data === 'object' && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : null;
}

async function readRow(
  spec: GuardedUpdateSpec,
  nonprofitId: string,
): Promise<{ row: Record<string, unknown> | null; failed: boolean }> {
  const select = [...new Set(['id', ...spec.readColumns])].join(', ');
  let query = editClient().from(spec.table).select(select).eq('id', spec.rowId);
  if (!spec.isOrgRow) query = query.eq('nonprofit_id', nonprofitId);
  const res = await query.maybeSingle();
  if (res.error) return { row: null, failed: true };
  return { row: asRow(res.data), failed: false };
}

const fail = (message: string): AssistantActionResult => ({ success: false, data: null, message });

export async function guardedUpdate(
  payload: Record<string, unknown>,
  nonprofitId: string,
  spec: GuardedUpdateSpec,
): Promise<AssistantActionResult> {
  if (payload.executeImmediately !== true) return fail(NOT_APPROVED);
  if (!nonprofitId || (spec.isOrgRow && spec.rowId !== nonprofitId)) return fail(spec.notFound);

  const first = await readRow(spec, nonprofitId);
  if (first.failed) return fail('I could not read the current record, so nothing was changed.');
  if (!first.row) return fail(spec.notFound);

  const editedKeys = Object.keys(spec.columns).filter((key) => spec.columns[key] in spec.patch);
  if (editedKeys.length === 0) return fail('There was nothing to change.');
  const stale = staleEditRefusal(payload, editedKeys, first.row, spec.columns);
  if (stale) return fail(stale);

  if (spec.authorize) {
    const denial = await spec.authorize(first.row);
    if (denial) return fail(denial);
  }

  let query = editClient()
    .from(spec.table)
    .update({ ...spec.patch, ...(spec.extra ?? {}) })
    .eq('id', spec.rowId);
  if (!spec.isOrgRow) query = query.eq('nonprofit_id', nonprofitId);
  const stored = readStoredFrom(payload);
  for (const key of editedKeys) {
    if (!stored || !(key in stored)) continue;
    const seen: FromScalar = stored[key];
    query = seen === null ? query.is(spec.columns[key], null) : query.eq(spec.columns[key], seen);
  }
  const res = await query.select('id');
  if (res.error) return fail(`${spec.denied} (${res.error.message})`);
  if (Array.isArray(res.data) && res.data.length > 0) {
    return { success: true, data: { id: spec.rowId, changed: editedKeys }, message: spec.success };
  }

  const again = await readRow(spec, nonprofitId);
  if (again.row && staleEditRefusal(payload, editedKeys, again.row, spec.columns)) {
    return fail(STALE_REFUSAL);
  }
  return fail(spec.denied);
}
