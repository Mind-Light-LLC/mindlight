/**
 * Client half of the stale check for Phil's Organization and people edits.
 *
 * When Phil stages an edit, the Edge reads the record's current values and
 * stores them on the staged args under `__from` (Edge module
 * `supabase/functions/_shared/world-model/registry/staleCheck.ts`). The work-item
 * bridge passes those args to the client handler verbatim, so the handler can
 * compare what the approver saw with what the row holds now.
 *
 * This mirrors the Edge `staleRefusal` (no cross-runtime import is allowed), with
 * one narrowing: only the fields this edit writes are compared. The card showed
 * "from -> to" for those fields only, so a teammate changing an unrelated field
 * meanwhile does not void the approval. An edited field whose stored value
 * differs from the live one, or cannot be compared, refuses: fail closed. A
 * failed stage-time read stores no values and is never compared; the card told
 * the approver the current value could not be read.
 *
 * Pure. No `any`, no em dashes.
 */

/** Reserved staged-args key carrying the value read at stage time. */
export const CHANGE_FROM_KEY = '__from';

/** Same words as the Edge refusal, so the person hears one message everywhere. */
export const STALE_REFUSAL =
  'This changed since Phil proposed it. Ask again to see the current value.';

export type FromScalar = string | number | boolean | null;

function isScalar(value: unknown): value is FromScalar {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

/** The stored "from" values, or null when absent, malformed or a failed read. */
export function readStoredFrom(
  payload: Record<string, unknown>,
): Record<string, FromScalar> | null {
  const raw = payload[CHANGE_FROM_KEY];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (rec.read !== 'ok') return null;
  const vals = rec.values;
  if (!vals || typeof vals !== 'object' || Array.isArray(vals)) return null;
  const out: Record<string, FromScalar> = {};
  for (const [key, value] of Object.entries(vals as Record<string, unknown>)) {
    if (isScalar(value)) out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * The refusal when any edited key moved since staging, else null. `columns`
 * maps each edited arg key to its column on the live row.
 */
export function staleEditRefusal(
  payload: Record<string, unknown>,
  editedKeys: readonly string[],
  live: Record<string, unknown>,
  columns: Readonly<Record<string, string>>,
): string | null {
  const stored = readStoredFrom(payload);
  if (!stored) return null;
  for (const key of editedKeys) {
    if (!(key in stored)) continue;
    const column = columns[key] ?? key;
    if (!(column in live) || live[column] !== stored[key]) return STALE_REFUSAL;
  }
  return null;
}
