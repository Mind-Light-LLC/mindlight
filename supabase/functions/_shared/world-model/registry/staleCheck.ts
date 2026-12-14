/**
 * The "from" half of a staged edit, and the stale check that guards it.
 *
 * When Phil stages an edit to an existing record, the stage step reads the
 * record's current value and stores it on the staged args under the reserved key
 * `__from` (`CHANGE_FROM_KEY`). The approval card shows it as "from -> to". When
 * the approved edit runs, the handler compares the stored value with the live one
 * and refuses, writing nothing, if they differ: the person approved a change from
 * a value that is no longer there.
 *
 * Shape of `__from`:
 *   { read: 'ok', values: { <arg key>: <value read at stage time> } }
 *   { read: 'failed' }   the stage-time read failed; the card said so in words
 *
 * The keys of `values` are the capability's own arg keys, so "from" and "to"
 * line up by key. A failed read carries no values and is never compared: the
 * approver saw that the current value could not be read and approved anyway.
 *
 * Pure. No I/O, no `any`, no em dashes.
 */

/** Reserved staged-args key carrying the value read at stage time. */
export const CHANGE_FROM_KEY = '__from';

/** A value a change row can carry. */
export type ChangeScalar = string | number | boolean | null;

/** What the stage-time read stored under `CHANGE_FROM_KEY`. */
export type StagedFrom = { read: 'ok'; values: Record<string, ChangeScalar> } | { read: 'failed' };

/** The plain refusal a handler returns when the record moved after staging. */
export const STALE_REFUSAL =
  'This changed since Phil proposed it. Ask again to see the current value.';

function isScalar(value: unknown): value is ChangeScalar {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

/**
 * Parse `args.__from` defensively. Returns null when absent or malformed, so a
 * malformed value is treated exactly like a stage that never read anything.
 */
export function readStagedFrom(args: Record<string, unknown>): StagedFrom | null {
  const raw = args[CHANGE_FROM_KEY];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (rec.read === 'failed') return { read: 'failed' };
  if (rec.read !== 'ok') return null;
  const vals = rec.values;
  if (!vals || typeof vals !== 'object' || Array.isArray(vals)) return null;
  const values: Record<string, ChangeScalar> = {};
  for (const [key, value] of Object.entries(vals as Record<string, unknown>)) {
    if (isScalar(value)) values[key] = value;
  }
  return Object.keys(values).length > 0 ? { read: 'ok', values } : null;
}

/** The args with any `__from` removed, so a model can never supply its own. */
export function withoutStagedFrom(args: Record<string, unknown>): Record<string, unknown> {
  const { [CHANGE_FROM_KEY]: _dropped, ...rest } = args;
  return rest;
}

/**
 * Compare the stored "from" with the live values the handler just read. Returns
 * the refusal message when any stored key differs or cannot be compared (fail
 * closed), else null. No stored "from", or a failed read, is never stale.
 */
export function staleRefusal(
  args: Record<string, unknown>,
  live: Record<string, unknown>,
): string | null {
  const from = readStagedFrom(args);
  if (!from || from.read !== 'ok') return null;
  for (const [key, value] of Object.entries(from.values)) {
    if (!(key in live) || live[key] !== value) return STALE_REFUSAL;
  }
  return null;
}

/** True when the args carry a readable stored "from" the handler must check. */
export function needsStaleCheck(args: Record<string, unknown>): boolean {
  return readStagedFrom(args)?.read === 'ok';
}
