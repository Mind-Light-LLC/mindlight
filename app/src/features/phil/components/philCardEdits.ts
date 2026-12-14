/**
 * What a person typed into a Phil form card, turned into the approve payload.
 *
 * The card's inputs are controlled (`PhilCardFields.tsx`), so Approve sends
 * the values on screen, not the values Phil staged. Only fields the person
 * actually changed are patched into the actions; untouched fields keep their
 * staged value exactly (an array staged as a list is never flattened into the
 * comma-joined text the card displays). Each patched action carries the change
 * record on `preconditions.humanEdits` (`{ key, label, from, to }`), so the
 * receipt and audit trail show what the person corrected.
 *
 * An invalid edit (a required field cleared, a number that is not a number, a
 * date that is not a date, an option the card does not offer) is refused here:
 * nothing is sent. The server re-checks anything it stores
 * (`work-item-edit-args`), so this is the first gate, not the only one.
 *
 * Pure. No `any`, no em dashes.
 */
import type { PhilCardField } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../lam';

export type CardFieldValue = string | boolean;
export type CardFieldValues = Readonly<Record<string, CardFieldValue>>;
export type StagedScalar = string | number | boolean | null;

export interface CardFieldChange {
  key: string;
  label: string;
  from: StagedScalar;
  to: StagedScalar;
}

export type CardEditResult =
  { ok: true; changes: CardFieldChange[] } | { ok: false; errors: Record<string, string> };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The value an input shows for a staged field before anyone touches it. */
export function initialFieldValue(field: PhilCardField): CardFieldValue {
  if (field.type === 'checkbox') return field.value === true;
  return field.value === null || field.value === undefined ? '' : String(field.value);
}

export function initialFieldValues(
  fields: readonly PhilCardField[],
): Record<string, CardFieldValue> {
  return Object.fromEntries(fields.map((f) => [f.key, initialFieldValue(f)]));
}

function parseValue(
  field: PhilCardField,
  raw: CardFieldValue,
): { ok: true; value: StagedScalar } | { ok: false; error: string } {
  if (field.type === 'checkbox') return { ok: true, value: raw === true };
  const text = String(raw).trim();
  if (!text) {
    return field.required
      ? { ok: false, error: `${field.label} is required.` }
      : { ok: true, value: null };
  }
  if (field.type === 'number') {
    const n = Number(text.replace(/[$,\s]/g, ''));
    return Number.isFinite(n)
      ? { ok: true, value: n }
      : { ok: false, error: `${field.label} must be a number.` };
  }
  if (field.type === 'date' && !DATE_RE.test(text)) {
    return { ok: false, error: `${field.label} must be a date (YYYY-MM-DD).` };
  }
  if (field.type === 'select' && field.options && !field.options.includes(text)) {
    return { ok: false, error: `${field.label} must be one of the listed options.` };
  }
  return { ok: true, value: text };
}

/** Compare the on-screen values with the staged ones. Refuses any invalid edit. */
export function diffCardEdits(
  fields: readonly PhilCardField[],
  values: CardFieldValues,
): CardEditResult {
  const errors: Record<string, string> = {};
  const changes: CardFieldChange[] = [];
  for (const field of fields) {
    const raw = values[field.key];
    if (raw === undefined || raw === initialFieldValue(field)) continue;
    const parsed = parseValue(field, raw);
    if (parsed.ok === false) {
      errors[field.key] = parsed.error;
      continue;
    }
    const from = field.value ?? null;
    if (parsed.value !== from) {
      changes.push({ key: field.key, label: field.label, from, to: parsed.value });
    }
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, changes };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Patch the changed values into the actions (args for an assistant action,
 * `args.patch` for a form patch; navigation and context reads are left alone)
 * and record the change on `preconditions.humanEdits`.
 */
export function applyCardEdits(
  actions: readonly TaskActionV1[],
  changes: readonly CardFieldChange[],
): TaskActionV1[] {
  if (changes.length === 0) return [...actions];
  const patch: Record<string, StagedScalar> = Object.fromEntries(changes.map((c) => [c.key, c.to]));
  const humanEdits = changes.map((c) => ({ ...c }));
  return actions.map((action) => {
    if (action.actionKind === 'navigate' || action.actionKind === 'fetch_context') return action;
    const prevArgs = isRecord(action.args) ? action.args : {};
    const args =
      action.actionKind === 'form_patch'
        ? {
            ...prevArgs,
            patch: { ...(isRecord(prevArgs.patch) ? prevArgs.patch : {}), ...patch },
          }
        : { ...prevArgs, ...patch };
    return {
      ...action,
      args,
      preconditions: { ...(action.preconditions ?? {}), humanEdits },
    };
  });
}
