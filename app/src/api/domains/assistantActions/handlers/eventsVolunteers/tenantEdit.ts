/**
 * The approved-edit runner the Events and volunteers handlers share (area cell
 * PHIL-EDIT-EVENTS-VOLUNTEERS).
 *
 * Every Phil edit in this area runs the same four steps, in order, and writes
 * nothing unless all of them pass:
 *
 *   1. Approved run only. `executeImmediately === true` is set by
 *      `assistantActions.executeWorkItem` after the server `work-item-approve`
 *      gate, and `execute()` strips it from untrusted payloads. Anything else is
 *      refused, so nothing runs before a person approves.
 *   2. Re-read the row, scoped to the caller's organization (`nonprofit_id`).
 *   3. Stale check. The stage step stored the values it read under `__from`;
 *      if any of them differs from the row now, refuse. This mirrors
 *      `supabase/functions/_shared/world-model/registry/staleCheck.ts` (no
 *      cross-runtime import is allowed, so the rule is restated here).
 *   4. Update, scoped to the same organization, and confirm a row came back
 *      (row-level security can refuse silently with zero rows).
 *
 * No `any`. No em dashes.
 */

import api from '@api/client';
import type { AssistantActionPayload, AssistantActionResult } from '../../../assistantActionsTypes';

type Scalar = string | number | boolean | null;
type Row = Record<string, unknown>;

export interface RowResult {
  data: Row | null;
  error: { message: string } | null;
}

/** The slice of the Supabase query builder these handlers use. */
export interface RowChain {
  eq(column: string, value: unknown): RowChain;
  select(columns: string): RowChain;
  maybeSingle(): Promise<RowResult>;
  single(): Promise<RowResult>;
}

interface RowClient {
  from(table: string): {
    select(columns: string): RowChain;
    update(values: Row): RowChain;
    insert(values: Row): RowChain;
  };
  auth: { getUser(): Promise<{ data: { user: { id: string } | null } }> };
}

export const rowClient = (): RowClient => api.supabase as unknown as RowClient;

/** Same words as the Edge `STALE_REFUSAL`. */
export const STALE_REFUSAL =
  'This changed since Phil proposed it. Ask again to see the current value.';

export const NOT_APPROVED: AssistantActionResult = {
  success: false,
  data: null,
  message: 'This change needs your approval before Phil can make it.',
};

export const refuse = (message: string): AssistantActionResult => ({
  success: false,
  data: null,
  message,
});

export function isApprovedRun(payload: AssistantActionPayload): boolean {
  return payload.executeImmediately === true;
}

export function textArg(payload: AssistantActionPayload, key: string): string {
  const value = payload[key];
  return typeof value === 'string' ? value.trim() : '';
}

function isScalar(value: unknown): value is Scalar {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

/** The values the stage step read, or null when it read nothing comparable. */
export function stagedFrom(payload: AssistantActionPayload): Record<string, Scalar> | null {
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

/** Refusal when a stored "from" no longer matches the live value (fails closed). */
export function staleRefusal(payload: AssistantActionPayload, live: Row): string | null {
  const from = stagedFrom(payload);
  if (!from) return null;
  for (const [key, value] of Object.entries(from)) {
    if (!(key in live) || live[key] !== value) return STALE_REFUSAL;
  }
  return null;
}

export interface TenantEditSpec {
  table: string;
  /** The payload key holding the record id. */
  idKey: string;
  /** Arg key -> column, exactly as the tool's declared `change.current.columns`. */
  columns: Readonly<Record<string, string>>;
  /** Plain noun for messages, e.g. "event". */
  noun: string;
  /** The update to apply, or a refusal message. `live` is keyed by arg key. */
  patch: (payload: AssistantActionPayload, live: Row) => Promise<Row | string> | Row | string;
  done: (live: Row) => string;
}

/** Run one approved, tenant-scoped, stale-checked edit. Never throws. */
export async function runTenantEdit(
  spec: TenantEditSpec,
  payload: AssistantActionPayload,
  nonprofitId: string,
): Promise<AssistantActionResult> {
  if (!isApprovedRun(payload)) return NOT_APPROVED;
  const id = textArg(payload, spec.idKey);
  if (!id || !nonprofitId) return refuse(`I need to know which ${spec.noun} to change.`);
  const columns = [...new Set(Object.values(spec.columns))].join(', ');
  try {
    const read = await rowClient()
      .from(spec.table)
      .select(columns)
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .maybeSingle();
    if (read.error || !read.data) {
      return refuse(`I could not find that ${spec.noun} in your organization.`);
    }
    const row = read.data;
    const live: Row = {};
    for (const [argKey, column] of Object.entries(spec.columns)) live[argKey] = row[column];
    const stale = staleRefusal(payload, live);
    if (stale) return refuse(stale);
    const patch = await spec.patch(payload, live);
    if (typeof patch === 'string') return refuse(patch);
    if (Object.keys(patch).length === 0) return refuse('There is nothing to change.');
    const written = await rowClient()
      .from(spec.table)
      .update(patch)
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .select('id')
      .maybeSingle();
    if (written.error || !written.data) {
      return refuse(
        `I could not save the change to that ${spec.noun}. You may not have permission to edit it.`,
      );
    }
    return { success: true, data: written.data, message: spec.done(live) };
  } catch {
    return refuse(`Something went wrong saving that ${spec.noun}. Nothing was changed.`);
  }
}
