import { api } from '../../../../client';
import type { AssistantActionPayload, AssistantActionResult } from '../../../assistantActionsTypes';

/**
 * The client half of a staged donor edit (PHIL-EDIT-DONORS).
 *
 * Phil stages an edit on the Edge and stores the value it read at stage time
 * under `__from` (see `supabase/functions/_shared/world-model/registry/
 * staleCheck.ts`, which this mirrors: the two runtimes never import each
 * other). These handlers run only after the person approves the card. Each one:
 *
 *   1. reads the record again, constrained to the caller's org by
 *      `nonprofit_id` (the org comes from the session, never from the payload),
 *   2. refuses, writing nothing, when any stored "from" no longer matches,
 *   3. writes with the same org constraint and checks one row changed.
 *
 * The writes run under the person's own session, so the table's RLS policies
 * decide what they may change, exactly as if they edited it by hand.
 *
 * No `any`, no em dashes.
 */

export type Scalar = string | number | boolean | null;

/** Reserved payload key carrying the value read at stage time. */
export const CHANGE_FROM_KEY = '__from';

/** Same words as the Edge `STALE_REFUSAL`. */
export const STALE_REFUSAL =
  'This changed since Phil proposed it. Ask again to see the current value.';

type ErrorShape = { message: string } | null;
interface Result {
  data: unknown;
  error: ErrorShape;
}
interface Filter extends PromiseLike<Result> {
  eq(column: string, value: string): Filter;
  select(columns: string): Filter;
  limit(count: number): Filter;
  maybeSingle(): PromiseLike<Result>;
}
interface Table {
  select(columns: string): Filter;
  update(values: Record<string, unknown>): Filter;
}
interface EditClient {
  from(table: string): Table;
}

function client(): EditClient {
  return api.supabase as unknown as EditClient;
}

function isScalar(value: unknown): value is Scalar {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

/** The stored "from" values, or null when absent, failed, or malformed. */
export function storedFrom(payload: AssistantActionPayload): Record<string, Scalar> | null {
  const raw = payload[CHANGE_FROM_KEY];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (rec.read !== 'ok') return null;
  const vals = rec.values;
  if (!vals || typeof vals !== 'object' || Array.isArray(vals)) return null;
  const out: Record<string, Scalar> = {};
  for (const [key, value] of Object.entries(vals as Record<string, unknown>)) {
    if (isScalar(value)) out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * The refusal when any stored "from" differs from the live value, else null.
 * Fails closed: a stored key the live read lacks is stale. No stored "from"
 * (a failed stage read the approver saw in words) is never stale.
 */
export function staleRefusal(
  payload: AssistantActionPayload,
  live: Record<string, Scalar>,
): string | null {
  const from = storedFrom(payload);
  if (!from) return null;
  for (const [key, value] of Object.entries(from)) {
    if (!(key in live) || live[key] !== value) return STALE_REFUSAL;
  }
  return null;
}

/** A trimmed non-empty string from the payload, or null. */
export function str(payload: AssistantActionPayload, key: string): string | null {
  const value = payload[key];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** A finite number from the payload (numbers or numeric strings), or null. */
export function num(payload: AssistantActionPayload, key: string): number | null {
  const value = payload[key];
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** A boolean from the payload, or null when absent or not a boolean. */
export function bool(payload: AssistantActionPayload, key: string): boolean | null {
  const value = payload[key];
  return typeof value === 'boolean' ? value : null;
}

/** A present text arg as its new column value (empty text clears it), or undefined. */
export function textPatch(payload: AssistantActionPayload, key: string): string | null | undefined {
  if (!(key in payload)) return undefined;
  return str(payload, key);
}

/** True when any patched column differs from the live value behind it. */
export function differs(
  patch: Record<string, unknown>,
  live: Record<string, Scalar>,
  map: Readonly<Record<string, string>>,
): boolean {
  return Object.entries(patch).some(([column, value]) => {
    const key = Object.keys(map).find((k) => map[k] === column);
    return key === undefined || live[key] !== value;
  });
}

export const notFound = (what: string) =>
  `I could not find that ${what} in this workspace, so nothing was changed.`;

export const nothingToChange = (what: string) =>
  `Nothing to change on the ${what}: the approved values match what is there now.`;

/** The result of a create call: a refusal naming what failed, or done with the new id. */
export function created(
  res: { data: { id: string } | null; error: ErrorShape },
  what: string,
  message: string,
): AssistantActionResult {
  if (res.error || !res.data) {
    return refuse(`Could not ${what}: ${res.error?.message ?? 'no row returned'}`);
  }
  return done(message, { id: res.data.id });
}

export function refuse(message: string): AssistantActionResult {
  return { success: false, data: null, message };
}

export function done(message: string, data: unknown = null): AssistantActionResult {
  return { success: true, data, message };
}

/**
 * The user-session client, narrowed. Handlers write every query with a literal
 * table and column list at the call site (`db().from('donations')...`) so the
 * schema gate's reference scan sees each table and column they touch; a helper
 * that took the table name as a variable would hide them from it.
 */
export function db(): EditClient {
  return client();
}

/**
 * One org-scoped row read, as the tool's own arg keys (the same keys the Edge
 * stage read used), or null when the row is missing, belongs to another org, or
 * the read failed. `columns` maps arg key to column.
 */
export function liveValues(
  res: Result,
  columns: Readonly<Record<string, string>>,
): Record<string, Scalar> | null {
  if (res.error || !Array.isArray(res.data) || res.data.length !== 1) return null;
  const row = res.data[0] as Record<string, unknown>;
  const out: Record<string, Scalar> = {};
  for (const [key, column] of Object.entries(columns)) {
    const value = row[column];
    if (!isScalar(value)) return null;
    out[key] = value;
  }
  return out;
}

/**
 * The outcome of an org-scoped update that selected `id` back with
 * `.maybeSingle()`: ok only if exactly one row changed (more than one is an
 * error from PostgREST, none is null data).
 */
export function oneChanged(res: Result): { ok: boolean; message: string | null } {
  if (res.error) return { ok: false, message: res.error.message };
  // An update read back with `.maybeSingle()` returns the one row as an object.
  const changed = Array.isArray(res.data)
    ? res.data.length
    : res.data && typeof res.data === 'object'
      ? 1
      : 0;
  if (changed !== 1) return { ok: false, message: 'You may not have access to change that.' };
  return { ok: true, message: null };
}

/** Run a query, turning a thrown error into an error result. */
export async function settle(query: PromiseLike<Result>): Promise<Result> {
  try {
    return await query;
  } catch (e) {
    return { data: null, error: { message: e instanceof Error ? e.message : String(e) } };
  }
}

/** The signed-in user's id, or null. */
export async function currentUserId(): Promise<string | null> {
  try {
    const auth = await api.supabase.auth.getUser();
    return auth.data.user?.id ?? null;
  } catch {
    return null;
  }
}

/** `archived` from the payload as a `deleted_at` value, or undefined when absent. */
export function archiveValue(
  payload: AssistantActionPayload,
  current: Scalar | undefined,
): string | null | undefined {
  const archived = bool(payload, 'archived');
  if (archived === null) return undefined;
  if (archived) return typeof current === 'string' && current ? current : new Date().toISOString();
  return null;
}
