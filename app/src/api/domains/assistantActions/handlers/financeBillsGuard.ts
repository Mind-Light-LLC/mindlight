/**
 * Guards shared by the finance bills handlers (vendors, vendor invoices, expense
 * requests): the approval-path check, the stale check, and payload parsing.
 *
 * APPROVAL PATH. Every finance bills handler writes only when the payload carries
 * `executeImmediately: true`. `assistantActions.execute` strips that key from any
 * untrusted payload (`stripAssistantActionBypassFlags`), and `executeWorkItem` adds it
 * only after the server `work-item-approve` gate has accepted the approver. So a
 * model-originated call, a tool-card replay, or any path that skipped approval is
 * refused here before a single read, whatever the shared metadata lists say.
 *
 * STALE CHECK. The client mirror of the Edge `staleRefusal`
 * (`supabase/functions/_shared/world-model/registry/staleCheck.ts`; no cross-runtime
 * import, so the small contract is repeated here on purpose). Phil stores the values
 * it read at stage time under `__from`; the handler re-reads the row and refuses,
 * writing nothing, when any stored value differs or cannot be compared.
 *
 * No `any`. No em dashes.
 */

import type { AssistantActionPayload, AssistantActionResult } from '../../assistantActionsTypes';
import { orgLocalDate } from '@lib/orgLocalDate';

export type BillsScalar = string | number | boolean | null;
export type BillsRow = Record<string, unknown>;

export const CHANGE_FROM_KEY = '__from';

export const STALE_REFUSAL =
  'This changed since Phil proposed it. Ask again to see the current value.';

export const NEEDS_APPROVAL =
  'This change runs only after someone approves the card Phil staged. Nothing changed.';

/** True only on the post-approval path (`executeWorkItem`). */
export function isApprovedRun(payload: AssistantActionPayload): boolean {
  return payload.executeImmediately === true;
}

export function refuse(message: string): AssistantActionResult {
  return { success: false, data: null, message };
}

function isScalar(value: unknown): value is BillsScalar {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

/** The stage-time values Phil read, or null when absent, failed or malformed. */
export function readStagedValues(
  payload: AssistantActionPayload,
): Record<string, BillsScalar> | null {
  const raw = payload[CHANGE_FROM_KEY];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (rec.read !== 'ok') return null;
  const vals = rec.values;
  if (!vals || typeof vals !== 'object' || Array.isArray(vals)) return null;
  const out: Record<string, BillsScalar> = {};
  for (const [key, value] of Object.entries(vals as Record<string, unknown>)) {
    if (isScalar(value)) out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Compare the stored "from" with the live row. `columns` maps each staged arg key
 * to its column. Any differing, unknown or unreadable key refuses (fail closed).
 */
export function staleRefusal(
  payload: AssistantActionPayload,
  live: BillsRow,
  columns: Readonly<Record<string, string>>,
): string | null {
  const from = readStagedValues(payload);
  if (!from) return null;
  for (const [key, value] of Object.entries(from)) {
    const column = columns[key];
    if (!column || !(column in live) || live[column] !== value) return STALE_REFUSAL;
  }
  return null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** A record id from the payload, or null. */
export function idArg(payload: AssistantActionPayload, key: string): string | null {
  const value = payload[key];
  return typeof value === 'string' && UUID_RE.test(value.trim()) ? value.trim() : null;
}

/** Trimmed non-empty text, or null. */
export function textArg(payload: AssistantActionPayload, key: string): string | null {
  const value = payload[key];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** A positive whole number of cents, or null. */
export function centsArg(payload: AssistantActionPayload, key: string): number | null {
  const value = payload[key];
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;
}

/** A YYYY-MM-DD date, or null. */
export function dateArg(payload: AssistantActionPayload, key: string): string | null {
  const value = textArg(payload, key);
  return value && DATE_RE.test(value) && !Number.isNaN(Date.parse(value)) ? value : null;
}

/** Today as YYYY-MM-DD in the org timezone, or the browser timezone when the org has none. */
export function todayIso(now: Date = new Date()): string {
  return orgLocalDate(now);
}

/** Integer cents as "$1,250.00". */
export function dollars(cents: unknown): string {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return 'an unknown amount';
  const abs = Math.abs(Math.trunc(cents));
  return `$${Math.floor(abs / 100).toLocaleString('en-US')}.${String(abs % 100).padStart(2, '0')}`;
}
