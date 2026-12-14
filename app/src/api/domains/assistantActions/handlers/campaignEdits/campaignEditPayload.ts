/**
 * Payload parsing and the stale check for the campaign edit handlers.
 *
 * The stale check mirrors the Edge one (`supabase/functions/_shared/world-model/
 * registry/staleCheck.ts`); the runtimes cannot import each other, so the shape
 * is duplicated on purpose. When Phil staged the edit it stored the value it read
 * under `__from`; on approval the handler re-reads the row and refuses, writing
 * nothing, when any stored value no longer matches. A failed stage-time read
 * (`{ read: 'failed' }`) is never compared: the card told the approver the
 * current value could not be read. A key the live row lacks fails closed.
 *
 * No `any`, no em dashes.
 */

import type { AssistantActionPayload } from '../../../assistantActionsTypes';
import type { Row } from './campaignEditStore';

/** Same words as the Edge `STALE_REFUSAL`, so both runtimes say one thing. */
export const STALE_REFUSAL =
  'This changed since Phil proposed it. Ask again to see the current value.';

export const NEEDS_APPROVAL =
  'This change runs only after someone approves it. Nothing was changed.';

type Scalar = string | number | boolean | null;

function isScalar(value: unknown): value is Scalar {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

/** The stored "from" values, or null when absent, malformed or a failed read. */
export function readStoredFrom(payload: AssistantActionPayload): Record<string, Scalar> | null {
  const raw = payload.__from;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (rec.read !== 'ok' || !rec.values || typeof rec.values !== 'object') return null;
  const values: Record<string, Scalar> = {};
  for (const [key, value] of Object.entries(rec.values as Record<string, unknown>)) {
    if (isScalar(value)) values[key] = value;
  }
  return Object.keys(values).length > 0 ? values : null;
}

/** Equal, or the same number written two ways (a numeric column read as text). */
function sameValue(stored: Scalar, live: unknown): boolean {
  if (stored === live) return true;
  if (stored === null || live === null || live === undefined) return false;
  if (typeof stored === 'boolean' || typeof live === 'boolean') return false;
  const a = Number(stored);
  const b = Number(live);
  return String(stored).trim() !== '' && Number.isFinite(a) && Number.isFinite(b) && a === b;
}

/** The refusal when the record moved since staging, else null. Fails closed. */
export function staleRefusalFor(payload: AssistantActionPayload, live: Row): string | null {
  const stored = readStoredFrom(payload);
  if (!stored) return null;
  for (const [key, value] of Object.entries(stored)) {
    if (!(key in live) || !sameValue(value, live[key])) return STALE_REFUSAL;
  }
  return null;
}

/** True only on the approved path: `executeWorkItem` sets it after the approve gate. */
export function isApproved(payload: AssistantActionPayload): boolean {
  return payload.executeImmediately === true;
}

export function idArg(payload: AssistantActionPayload, key: string): string {
  const raw = payload[key];
  return typeof raw === 'string' ? raw.trim() : '';
}

/** Outcome of parsing one optional field: absent, a value, or a plain error. */
export type Parsed<T> =
  { kind: 'absent' } | { kind: 'value'; value: T } | { kind: 'error'; message: string };

const ABSENT = { kind: 'absent' } as const;

export function textField(
  payload: AssistantActionPayload,
  key: string,
  label: string,
  required = false,
): Parsed<string | null> {
  const raw = payload[key];
  if (raw === undefined) return ABSENT;
  if (raw !== null && typeof raw !== 'string')
    return { kind: 'error', message: `${label} must be text.` };
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text && required) return { kind: 'error', message: `${label} cannot be empty.` };
  return { kind: 'value', value: text || null };
}

export function moneyField(
  payload: AssistantActionPayload,
  key: string,
  label: string,
): Parsed<number> {
  const raw = payload[key];
  if (raw === undefined || raw === null || raw === '') return ABSENT;
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/[$,\s]/g, ''));
  if (!Number.isFinite(n) || n < 0)
    return { kind: 'error', message: `${label} must be a dollar amount of 0 or more.` };
  return { kind: 'value', value: Math.round(n * 100) / 100 };
}

export function countField(
  payload: AssistantActionPayload,
  key: string,
  label: string,
): Parsed<number> {
  const raw = payload[key];
  if (raw === undefined || raw === null || raw === '') return ABSENT;
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/[,\s]/g, ''));
  if (!Number.isInteger(n) || n < 1)
    return { kind: 'error', message: `${label} must be a whole number of 1 or more.` };
  return { kind: 'value', value: n };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function dateField(
  payload: AssistantActionPayload,
  key: string,
  label: string,
): Parsed<string | null> {
  const raw = payload[key];
  if (raw === undefined) return ABSENT;
  if (raw === null || raw === '') return { kind: 'value', value: null };
  const text = typeof raw === 'string' ? raw.trim().slice(0, 10) : '';
  const valid = ISO_DATE.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`));
  if (!valid) return { kind: 'error', message: `${label} must be a date like 2026-06-30.` };
  return { kind: 'value', value: text };
}

/** Fold parsed fields into a patch; the first error wins. */
export function collectPatch(
  fields: ReadonlyArray<readonly [string, Parsed<string | number | null>]>,
): { patch: Row; error: string | null } {
  const patch: Row = {};
  for (const [column, parsed] of fields) {
    if (parsed.kind === 'error') return { patch: {}, error: parsed.message };
    if (parsed.kind === 'value') patch[column] = parsed.value;
  }
  return { patch, error: null };
}
