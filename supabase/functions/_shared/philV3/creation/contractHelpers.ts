/**
 * Pure validators and the `defineDraftContract` helper for Creation Studio
 * draft contracts.
 *
 * PURE TS ONLY, same rules as `types.ts`: no React, no @api, no browser globals.
 * `Date.parse` is used for calendar validation; it is standard ECMAScript and
 * available on the Edge mirror, so it does not count as a browser global.
 */
import type { DraftContract, DraftValidationIssue, DraftValidationResult } from './types.ts';

/** Narrow an unknown value to a plain object, or null. */
export function asRecord(candidate: unknown): Record<string, unknown> | null {
  return candidate && typeof candidate === 'object' && !Array.isArray(candidate)
    ? (candidate as Record<string, unknown>)
    : null;
}

/** Require a non-empty, non-whitespace string. */
export function requireNonEmpty(
  field: string,
  value: unknown,
  label?: string,
): DraftValidationIssue | null {
  if (typeof value === 'string' && value.trim().length > 0) return null;
  return { field, message: `${label ?? field} is required.` };
}

/**
 * Accept null / undefined (the field is optional) or a finite number that is
 * zero or greater. Anything else is an issue.
 */
export function nonNegativeNumber(
  field: string,
  value: unknown,
  label?: string,
): DraftValidationIssue | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return null;
  return { field, message: `${label ?? field} must be zero or more.` };
}

/**
 * Accept null / undefined or an ISO date string (`YYYY-MM-DD`, optionally with a
 * time part) that resolves to a real calendar date.
 */
export function isoDateOrNull(
  field: string,
  value: unknown,
  label?: string,
): DraftValidationIssue | null {
  if (value === null || value === undefined) return null;
  if (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}(T[\d:.]+([+-]\d{2}:\d{2}|Z)?)?$/.test(value.trim()) &&
    !Number.isNaN(Date.parse(value.trim()))
  ) {
    return null;
  }
  return { field, message: `${label ?? field} must be a valid date.` };
}

/**
 * Accept null / undefined or a value that is one of the allowed set. Empty
 * strings map to "not set" and pass, so an optional chip can be cleared.
 */
export function oneOf<T extends string>(
  field: string,
  value: unknown,
  allowed: readonly T[],
  label?: string,
): DraftValidationIssue | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string' && allowed.includes(value as T)) return null;
  return { field, message: `${label ?? field} is not a recognized option.` };
}

/**
 * Wire a record type's `empty`, defensive `parse`, and constraint checks into a
 * single `DraftContract`. `parse` coerces an unknown candidate into a typed
 * draft plus any structural issues; `check` returns constraint issues on the
 * parsed draft. A non-object candidate fails before either runs.
 */
export function defineDraftContract<TDraft>(config: {
  recordType: DraftContract<TDraft>['recordType'];
  empty: () => TDraft;
  parse: (candidate: Record<string, unknown>) => TDraft;
  check: (draft: TDraft) => Array<DraftValidationIssue | null>;
}): DraftContract<TDraft> {
  return {
    recordType: config.recordType,
    empty: config.empty,
    validate(candidate: unknown): DraftValidationResult<TDraft> {
      const record = asRecord(candidate);
      if (!record) {
        return { ok: false, issues: [{ field: 'draft', message: 'Draft must be an object.' }] };
      }
      const draft = config.parse(record);
      const issues = config.check(draft).filter((i): i is DraftValidationIssue => i !== null);
      return issues.length === 0 ? { ok: true, draft } : { ok: false, issues };
    },
  };
}
