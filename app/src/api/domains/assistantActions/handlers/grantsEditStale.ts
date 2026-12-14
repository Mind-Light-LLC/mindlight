/**
 * Client half of the stale check for Phil's grants edits.
 *
 * When Phil stages an edit, the Edge reads the record's current values and
 * stores them on the staged args under `__from` (see the Edge module
 * `supabase/functions/_shared/world-model/registry/staleCheck.ts`). The work-item
 * bridge passes those args to the client handler verbatim, so the handler can
 * compare what the approver saw with what the row holds now.
 *
 * This mirrors the Edge `staleRefusal` (no cross-runtime import is allowed), with
 * one narrowing: only the fields this edit writes are compared. The card showed
 * "from -> to" for those fields only, so a teammate changing an unrelated field
 * meanwhile does not void the approval. Any edited field whose stored value
 * differs from the live one, or cannot be compared, refuses: fail closed.
 *
 * Pure. No `any`, no em dashes.
 */

/** Reserved staged-args key carrying the value read at stage time. */
export const CHANGE_FROM_KEY = '__from';

/** Same words as the Edge refusal, so the person hears one message everywhere. */
export const STALE_REFUSAL =
  'This changed since Phil proposed it. Ask again to see the current value.';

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
export function readStoredFrom(args: Record<string, unknown>): Record<string, Scalar> | null {
  const raw = args[CHANGE_FROM_KEY];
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

/** Numeric columns may come back as a number or a numeric string. */
function sameValue(stored: Scalar, live: unknown): boolean {
  if (stored === live) return true;
  if (typeof stored === 'number' && typeof live === 'string' && live.trim() !== '') {
    return Number(live) === stored;
  }
  if (typeof stored === 'string' && typeof live === 'number' && stored.trim() !== '') {
    return Number(stored) === live;
  }
  return false;
}

/**
 * The refusal when any edited key's stored "from" no longer matches the live
 * row, else null. No stored "from" (or a failed stage-time read the approver was
 * told about) is never stale.
 */
export function editedStaleRefusal(
  args: Record<string, unknown>,
  editedKeys: readonly string[],
  live: Record<string, unknown>,
): string | null {
  const from = readStoredFrom(args);
  if (!from) return null;
  for (const key of editedKeys) {
    if (!(key in from)) continue;
    if (!(key in live) || !sameValue(from[key], live[key])) return STALE_REFUSAL;
  }
  return null;
}
