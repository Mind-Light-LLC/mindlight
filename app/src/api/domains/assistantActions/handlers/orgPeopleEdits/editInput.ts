/**
 * Validation for the untrusted fields of a staged Organization and people edit.
 * The staged args come from the model, so every value is narrowed here before a
 * patch is built. A key that is absent means "leave it"; null or a blank string
 * means "clear it" where the column allows. Pure. No `any`, no em dashes.
 */

export type TextEdit =
  { kind: 'absent' } | { kind: 'set'; value: string | null } | { kind: 'invalid'; message: string };

const MAX_TEXT = 1000;

/** A text field: trimmed, blank becomes null, capped in length. */
export function readTextEdit(
  payload: Record<string, unknown>,
  key: string,
  label: string,
  max = MAX_TEXT,
): TextEdit {
  if (!(key in payload)) return { kind: 'absent' };
  const raw = payload[key];
  if (raw === null) return { kind: 'set', value: null };
  if (typeof raw !== 'string') return { kind: 'invalid', message: `${label} must be text.` };
  const value = raw.trim();
  if (value.length > max) {
    return { kind: 'invalid', message: `${label} is too long (${max} characters at most).` };
  }
  return { kind: 'set', value: value || null };
}

/** One of a closed set of values, or invalid. */
export function readChoice<T extends string>(
  payload: Record<string, unknown>,
  key: string,
  label: string,
  allowed: readonly T[],
): { kind: 'absent' } | { kind: 'set'; value: T } | { kind: 'invalid'; message: string } {
  if (!(key in payload)) return { kind: 'absent' };
  const raw = payload[key];
  const match = allowed.find((option) => option === raw);
  return match
    ? { kind: 'set', value: match }
    : { kind: 'invalid', message: `${label} must be one of: ${allowed.join(', ')}.` };
}

/** A required record id from the payload, or null. */
export function readId(payload: Record<string, unknown>, key: string): string | null {
  const raw = payload[key];
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}
