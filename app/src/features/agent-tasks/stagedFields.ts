/**
 * The values of a staged Phil proposal a person may correct before approving.
 *
 * Read from `draft_action.taskAction.args` of a `phil_staged_action` (or
 * historical `phil_v3_staged_action`) row:
 * scalar values only, never a reserved key (`__from` and the like, or the
 * connector `operation_key`). The server applies the same rule and re-runs the
 * staging validators on save (`work-item-edit-args`), so this list decides what
 * the editor offers, not what is allowed.
 *
 * Pure. No `any`, no em dashes.
 */

export type StagedValue = string | number | boolean | null;
export type StagedFieldType = 'text' | 'textarea' | 'number' | 'date' | 'checkbox';

export interface StagedField {
  key: string;
  label: string;
  type: StagedFieldType;
  value: StagedValue;
}

export type StagedDraftValue = string | boolean;

const MAX_FIELDS = 24;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ACRONYMS: Readonly<Record<string, string>> = { id: 'ID', ein: 'EIN', url: 'URL', usd: 'USD' };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const ID_KEY = /(^id$|Id$|_id$)/;
const UUID_VALUE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Id keys and uuid values are not something a person can correct by reading them. */
export function isHiddenStagedKey(key: string, value: StagedValue): boolean {
  if (ID_KEY.test(key)) return true;
  return typeof value === 'string' && UUID_VALUE.test(value.trim());
}

const isScalar = (value: unknown): value is StagedValue =>
  value === null ||
  typeof value === 'string' ||
  typeof value === 'boolean' ||
  (typeof value === 'number' && Number.isFinite(value));

export function isEditableStagedKey(key: string): boolean {
  return key.trim().length > 0 && !key.startsWith('__') && key !== 'operation_key';
}

export function stagedFieldLabel(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .split(/\s+/);
  return words
    .map((w, i) => ACRONYMS[w.toLowerCase()] ?? (i === 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

function fieldType(key: string, value: StagedValue): StagedFieldType {
  if (typeof value === 'boolean') return 'checkbox';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'string' && DATE_RE.test(value.trim())) return 'date';
  if (typeof value === 'string' && value.length > 100) return 'textarea';
  if (value === null) {
    if (
      key === 'amount' ||
      key === 'goal' ||
      key.endsWith('_cents') ||
      key.endsWith('_awarded') ||
      key.endsWith('_amount')
    ) {
      return 'number';
    }
    if (
      key === 'deadline' ||
      key.endsWith('_date') ||
      key.endsWith('_start') ||
      key.endsWith('_end')
    ) {
      return 'date';
    }
  }
  return 'text';
}

export const PHIL_STAGED_ACTION_KINDS = ['phil_staged_action', 'phil_v3_staged_action'] as const;

/** The editable values of a work item's staged draft; empty when it has none. */
export function parseStagedFields(draftAction: unknown): StagedField[] {
  if (
    !isRecord(draftAction) ||
    (draftAction.kind !== 'phil_staged_action' && draftAction.kind !== 'phil_v3_staged_action')
  ) {
    return [];
  }
  const action = draftAction.taskAction;
  if (!isRecord(action) || !isRecord(action.args)) return [];
  const out: StagedField[] = [];
  for (const [key, value] of Object.entries(action.args)) {
    if (out.length >= MAX_FIELDS) break;
    if (!isEditableStagedKey(key) || !isScalar(value) || isHiddenStagedKey(key, value)) continue;
    out.push({ key, label: stagedFieldLabel(key), type: fieldType(key, value), value });
  }
  return out;
}

export function stagedDraftValue(field: StagedField): StagedDraftValue {
  if (field.type === 'checkbox') return field.value === true;
  return field.value === null ? '' : String(field.value);
}

export type StagedEditResult =
  { ok: true; edits: Record<string, StagedValue> } | { ok: false; errors: Record<string, string> };

/** The values a person changed, typed like the staged ones. Refuses a bad number. */
export function stagedEdits(
  fields: readonly StagedField[],
  draft: Readonly<Record<string, StagedDraftValue>>,
): StagedEditResult {
  const edits: Record<string, StagedValue> = {};
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const raw = draft[field.key];
    if (raw === undefined || raw === stagedDraftValue(field)) continue;
    if (typeof raw === 'boolean') {
      edits[field.key] = raw;
      continue;
    }
    const text = raw.trim();
    if (field.type === 'number' && text) {
      const n = Number(text.replace(/[$,\s]/g, ''));
      if (!Number.isFinite(n)) {
        errors[field.key] = `${field.label} must be a number.`;
        continue;
      }
      edits[field.key] = n;
      continue;
    }
    edits[field.key] = text ? text : null;
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, edits };
}
