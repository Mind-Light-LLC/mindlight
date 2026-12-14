/**
 * Finance ledger edits Phil stages and a person approves (area cell
 * UPKEEP-PHIL-EDIT-FINANCE-LEDGER, 2026-11-25).
 *
 *   transaction_update     one `financial_transactions` row of the caller's org
 *   financial_goal_cancel  archive one `nonprofit_goals` row (status 'cancelled')
 *
 * This handler runs only from the approval path (`assistantActions.execute`
 * after the work item is approved); the Edge capability of the same name is a
 * stage-only stub. Before writing it:
 *
 *   1. reads the row scoped to `nonprofitId` (another org's row reads as missing);
 *   2. refuses a stale approval: `__from` holds what Phil read when it proposed the
 *      change, and any difference from the live row means the person approved a
 *      change from a value that is no longer there;
 *   3. applies the Spending editor's ownership rule: category, fund and memo are
 *      ours on any row; amount, date, vendor and description are writable only on
 *      a manual entry, since a bank or QuickBooks sync would overwrite them.
 *
 * The write carries an org guard and is read back. RECORDS ONLY: nothing here
 * moves money or calls a payment provider. No `any`, no em dashes.
 */

import api from '@api/client';
import type { AssistantActionHandler, AssistantActionResult } from '../../assistantActionsTypes';

const TABLE = 'financial_transactions';

/** Same text as the Edge `STALE_REFUSAL` (staleCheck.ts), so both runtimes say one thing. */
export const STALE_REFUSAL =
  'This changed since Phil proposed it. Ask again to see the current value.';

const ATTRIBUTION_KEYS = ['category', 'fund_type', 'memo'] as const;
const SOURCE_FACT_KEYS = ['amount', 'transaction_date', 'vendor_name', 'description'] as const;
const EDIT_KEYS = [...ATTRIBUTION_KEYS, ...SOURCE_FACT_KEYS] as const;
type EditKey = (typeof EDIT_KEYS)[number];

const FUND_TYPES = new Set(['unrestricted', 'temporarily_restricted', 'permanently_restricted']);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

type Scalar = string | number | boolean | null;
type Patch = Partial<Record<EditKey, string | number | null>>;

function fail(message: string): AssistantActionResult {
  return { success: false, data: null, message };
}

/**
 * True when we are the book of record for the row. Mirrors `isManualEntry` in
 * `src/features/financials/utils/expenseEditModel.ts` (src/api may not import a
 * feature); `financeLedgerEdit.test.ts` pins the rule case by case.
 */
export function isBookOfRecord(source: unknown): boolean {
  const s = (typeof source === 'string' ? source : 'manual').trim().toLowerCase();
  if (!s) return true;
  const connector = s === 'plaid' || s === 'quickbooks' || s === 'qb' || s.includes('quickbook');
  return !connector && s !== 'seed';
}

function isScalar(value: unknown): value is Scalar {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

/** The `__from` values Phil read at stage time, or null when absent, malformed or failed. */
function stagedFrom(payload: Record<string, unknown>): Record<string, Scalar> | null {
  const raw = payload.__from;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (rec.read !== 'ok' || !rec.values || typeof rec.values !== 'object') return null;
  const out: Record<string, Scalar> = {};
  for (const [key, value] of Object.entries(rec.values as Record<string, unknown>)) {
    if (isScalar(value)) out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Numeric columns can come back as a string; compare by value, not by type. */
function sameValue(stored: Scalar, live: unknown): boolean {
  if (typeof stored === 'number' && (typeof live === 'number' || typeof live === 'string')) {
    return Number(live) === stored;
  }
  return live === stored;
}

/** The refusal when the live row moved after staging (fails closed on a missing key). */
export function staleRefusal(
  payload: Record<string, unknown>,
  live: Record<string, unknown>,
): string | null {
  const from = stagedFrom(payload);
  if (!from) return null;
  for (const [key, value] of Object.entries(from)) {
    if (!(key in live) || !sameValue(value, live[key])) return STALE_REFUSAL;
  }
  return null;
}

/** Validate and collect the fields this edit sets. A string message is a refusal. */
export function buildPatch(payload: Record<string, unknown>): Patch | string {
  const patch: Patch = {};
  for (const key of EDIT_KEYS) {
    if (!(key in payload) || payload[key] === undefined) continue;
    const value = payload[key];
    if (key === 'amount') {
      const n = typeof value === 'string' ? Number(value) : value;
      if (typeof n !== 'number' || !Number.isFinite(n)) return 'The amount must be a number.';
      patch.amount = Math.round(n * 100) / 100;
    } else if (key === 'transaction_date') {
      if (typeof value !== 'string' || !ISO_DATE.test(value.trim())) {
        return 'The date must be written as YYYY-MM-DD.';
      }
      const iso = value.trim();
      if (Number.isNaN(new Date(`${iso}T00:00:00Z`).getTime())) return 'That date does not exist.';
      patch.transaction_date = iso;
    } else if (key === 'fund_type') {
      if (typeof value !== 'string' || !FUND_TYPES.has(value)) {
        return 'The fund must be unrestricted, temporarily restricted or permanently restricted.';
      }
      patch.fund_type = value;
    } else if (key === 'category') {
      if (typeof value !== 'string' || !value.trim()) return 'The category cannot be blank.';
      patch.category = value.trim();
    } else {
      if (value !== null && typeof value !== 'string') return `The ${key} must be text.`;
      const text = typeof value === 'string' ? value.trim() : '';
      patch[key] = text ? text : null;
    }
  }
  return Object.keys(patch).length > 0 ? patch : 'Nothing to change: no new value was given.';
}

const SELECT = ['id', 'source', ...EDIT_KEYS].join(', ');
const GOALS_TABLE = 'nonprofit_goals';
const GOAL_SELECT = 'id, name, status';

/** One row of the caller's org, or null (missing, another org's, or a read error). */
async function readOrgRow(
  table: string,
  select: string,
  id: string,
  nonprofitId: string,
): Promise<Record<string, unknown> | null> {
  const result = await api.query(table, (q) =>
    q.select(select).eq('id', id).eq('nonprofit_id', nonprofitId).limit(1),
  );
  const rows = Array.isArray(result.data) ? (result.data as Record<string, unknown>[]) : [];
  return result.error || rows.length !== 1 ? null : rows[0];
}

const readRow = (id: string, nonprofitId: string) => readOrgRow(TABLE, SELECT, id, nonprofitId);

/** Archive one goal (status 'cancelled'), the Goals tab's own soft delete. */
async function cancelGoal(
  payload: Record<string, unknown>,
  nonprofitId: string,
): Promise<AssistantActionResult> {
  const id = typeof payload.goal_id === 'string' ? payload.goal_id.trim() : '';
  if (!id) return fail('Which goal? A goal id is required.');
  if (payload.status !== undefined && payload.status !== 'cancelled') {
    return fail('A goal can only be cancelled here. Nothing changed.');
  }
  const row = await readOrgRow(GOALS_TABLE, GOAL_SELECT, id, nonprofitId);
  if (!row) return fail('That goal was not found in this workspace. Nothing changed.');
  const stale = staleRefusal(payload, row);
  if (stale) return fail(stale);
  const name = typeof row.name === 'string' && row.name.trim() ? row.name.trim() : 'The goal';
  if (row.status === 'cancelled') return fail(`${name} is already cancelled. Nothing changed.`);

  const write = await api.updateWhere(
    GOALS_TABLE,
    { id, nonprofit_id: nonprofitId },
    { status: 'cancelled', updated_at: new Date().toISOString() },
  );
  if (write.error) {
    const reason = write.error instanceof Error ? write.error.message : 'the save was refused';
    return fail(`Could not cancel the goal: ${reason}. Nothing changed.`);
  }
  const after = await readOrgRow(GOALS_TABLE, GOAL_SELECT, id, nonprofitId);
  if (after?.status !== 'cancelled') return fail('The goal did not take the change.');
  return { success: true, data: after, message: `${name} is cancelled. It stays on record.` };
}

async function updateTransaction(
  payload: Record<string, unknown>,
  nonprofitId: string,
): Promise<AssistantActionResult> {
  const id = typeof payload.transaction_id === 'string' ? payload.transaction_id.trim() : '';
  if (!id) return fail('Which transaction? A transaction id is required.');
  const patch = buildPatch(payload);
  if (typeof patch === 'string') return fail(patch);

  const row = await readRow(id, nonprofitId);
  if (!row) return fail('That transaction was not found in this workspace. Nothing changed.');
  const stale = staleRefusal(payload, row);
  if (stale) return fail(stale);

  const blocked = SOURCE_FACT_KEYS.filter((key) => key in patch);
  if (blocked.length > 0 && !isBookOfRecord(row.source)) {
    const label = String(row.source ?? 'your accounting system').replace(/_/g, ' ');
    return fail(
      `The ${blocked.join(', ').replace(/_/g, ' ')} came from ${label} and stay in step with it, ` +
        'so they are changed at the source. Nothing changed.',
    );
  }

  const write = await api.updateWhere(
    TABLE,
    { id, nonprofit_id: nonprofitId },
    { ...patch, updated_at: new Date().toISOString() },
  );
  if (write.error) {
    const reason = write.error instanceof Error ? write.error.message : 'the save was refused';
    return fail(`Could not update the transaction: ${reason}. Nothing changed.`);
  }

  const after = await readRow(id, nonprofitId);
  const landed = after !== null && Object.entries(patch).every(([k, v]) => sameValue(v, after[k]));
  if (!landed) return fail('The transaction did not take the change. Check it in Finance.');
  const fields = Object.keys(patch).join(', ').replace(/_/g, ' ');
  return { success: true, data: after, message: `Transaction updated: ${fields}.` };
}

export const financeLedgerEditHandlers: Record<string, AssistantActionHandler> = {
  transaction_update: updateTransaction,
  financial_goal_cancel: cancelGoal,
};
