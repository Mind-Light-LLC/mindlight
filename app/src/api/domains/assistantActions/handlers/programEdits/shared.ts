import { utcDateOnly } from '@lib/orgLocalDate';

/**
 * Shared guards for the Programs edits Phil stages and a person approves
 * (area cell UPKEEP-PHIL-EDIT-PROGRAMS, 2026-11-25).
 *
 * Three rules every program edit handler applies before it writes:
 *
 *   1. Approval only. `assistantActions.executeWorkItem` adds
 *      `executeImmediately: true` after the server `work-item-approve` gate
 *      passes; `assistantActions.execute` strips that flag from any untrusted
 *      payload. A handler that sees no flag refuses, so a direct call from a
 *      model tool card can never write.
 *   2. Stale refusal. `__from` holds the values Phil read when it proposed the
 *      change. Any difference from the live row means the person approved a
 *      change from a value that is no longer there, so nothing is written.
 *   3. Tenant scope. Every read and write is constrained to `nonprofitId`.
 *
 * No `any`, no em dashes.
 */

import type { AssistantActionPayload, AssistantActionResult } from '../../../assistantActionsTypes';

/** Same text as the Edge `STALE_REFUSAL` (staleCheck.ts), so both runtimes say one thing. */
export const STALE_REFUSAL =
  'This changed since Phil proposed it. Ask again to see the current value.';

export const APPROVAL_REQUIRED =
  'This change runs only after a person approves it on the card. Nothing changed.';

export type Scalar = string | number | boolean | null;

/** The sentence that refuses a value. */
export interface Refusal {
  readonly refusal: string;
}

export function fail(message: string): AssistantActionResult {
  return { success: false, data: null, message };
}

/** True only on the approve path (`executeWorkItem`), never from a raw tool call. */
export function isApproved(payload: AssistantActionPayload): boolean {
  return payload.executeImmediately === true;
}

export function text(payload: AssistantActionPayload, key: string): string {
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

/** The `__from` values Phil read at stage time, or null when absent, malformed or failed. */
function stagedFrom(payload: AssistantActionPayload): Record<string, Scalar> | null {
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
export function sameValue(stored: unknown, live: unknown): boolean {
  if (typeof stored === 'number' && (typeof live === 'number' || typeof live === 'string')) {
    return Number(live) === stored;
  }
  if (stored === null || stored === undefined) return live === null || live === undefined;
  return live === stored;
}

/**
 * The refusal when the live row moved after staging. `columns` maps each staged
 * arg key to its column on the live row. Fails closed: a staged key with no
 * column, or a column missing from the live row, counts as changed.
 */
export function staleRefusal(
  payload: AssistantActionPayload,
  live: Record<string, unknown>,
  columns: Readonly<Record<string, string>>,
): string | null {
  const from = stagedFrom(payload);
  if (!from) return null;
  for (const [key, value] of Object.entries(from)) {
    const column = columns[key];
    if (!column || !(column in live) || !sameValue(value, live[column])) return STALE_REFUSAL;
  }
  return null;
}

/** A money amount: a finite, non-negative number rounded to cents. */
export function money(value: unknown, label: string): number | Refusal {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) {
    return { refusal: `The ${label} must be a number.` };
  }
  if (n < 0) return { refusal: `The ${label} cannot be negative.` };
  return Math.round(n * 100) / 100;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A calendar date written as YYYY-MM-DD. */
export function isoDate(value: unknown, label: string): string | Refusal {
  if (typeof value !== 'string' || !ISO_DATE.test(value.trim())) {
    return { refusal: `The ${label} must be written as YYYY-MM-DD.` };
  }
  const iso = value.trim();
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || utcDateOnly(parsed) !== iso) {
    return { refusal: `That ${label} does not exist.` };
  }
  return iso;
}

/** Read the message off an api envelope error of unknown shape. */
export function errorText(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}
