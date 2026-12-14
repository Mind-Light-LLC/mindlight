/**
 * Coverage on every read (RV5, ledger PQ11).
 *
 * THE LEAK THIS CLOSES. Asked "how much have we received in donations?", Phil
 * summed a 10-gift `list_recent_donations` sample and stated $2,625 against a
 * real $169,100. The read was capped at its `limit`, and only 6 of 34 reads
 * said so: the rest returned a full-looking list whether or not rows were left
 * behind, so the model could not tell "these are all of them" from "these are
 * the first ten".
 *
 * WHAT THIS DOES. Every row-bearing read payload gets one `_coverage` block:
 * `{ complete, returned, total, isSample }`. `complete` is false when the read
 * itself says so, when the rows returned reached the limit the read was called
 * with (or its schema default), or when `boundReadPayload` capped a row list.
 * `total` is the true row count when the read knows it (a database count, or
 * the returned count when the list is complete), and null otherwise. The same
 * block rides on every source the read mints, so admission can check a figure
 * against it (sampleTotalGuard.ts) instead of trusting prompt text.
 *
 * Domain fact, not a model fact: a capped list is partial whatever reads it.
 * The one model-facing sentence (`SAMPLE_NOTE`) is a prompt rule and is
 * declared in scripts/audit/shim_registry.json (`read-sample-note`).
 *
 * Pure: no I/O, no clock, no `any`, no em dashes.
 */

/** What one read covered. Mirrors the ledger contract `{complete, returned, total or null, isSample}`. */
export interface ReadCoverage {
  readonly complete: boolean;
  readonly returned: number;
  readonly total: number | null;
  readonly isSample: boolean;
}

/**
 * Told to the model on a partial payload. A compensation shim (shim_registry
 * `read-sample-note`): the deterministic guard is the real control, this only
 * saves the turn a stripped sentence.
 */
export const SAMPLE_NOTE =
  'This list is partial. Do not add up or count these rows as a total; ' +
  'use a summary read (for giving, get_giving_summary) for totals and counts.';

/** The minimal schema slice a coverage read needs from a capability's `input`. */
export interface LimitSchema {
  readonly properties?: Readonly<Record<string, unknown>>;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function wholeNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : null;
}

/**
 * The limit a read ran with: the caller's `limit` clamped to the schema bounds,
 * else the schema default (`default`, or "Default N" in its description), else
 * the schema maximum, else null when the read takes no limit.
 */
export function effectiveLimit(
  args: Readonly<Record<string, unknown>>,
  schema: LimitSchema | undefined,
): number | null {
  const spec = asRecord(schema?.properties?.limit);
  if (!spec) return null;
  const min = wholeNumber(spec.minimum) ?? 1;
  const max = wholeNumber(spec.maximum);
  const asked = wholeNumber(args.limit);
  if (asked !== null) return Math.max(min, max !== null ? Math.min(asked, max) : asked);
  const declared = wholeNumber(spec.default);
  if (declared !== null) return declared;
  const described =
    typeof spec.description === 'string' ? /default\s+(\d+)/i.exec(spec.description) : null;
  return described ? Number(described[1]) : max;
}

/** The longest top-level row list in a payload, or null when it carries none. */
function rowCount(data: Readonly<Record<string, unknown>>): number | null {
  let widest: number | null = null;
  for (const [key, value] of Object.entries(data)) {
    if (key.startsWith('_') || !Array.isArray(value)) continue;
    widest = Math.max(widest ?? 0, value.length);
  }
  return widest;
}

/**
 * Coverage for one read, or null for a payload with no row list and no
 * declared coverage (a scalar aggregate has nothing to sample). `capped` is
 * true when `boundReadPayload` cut a row list on its way to the model.
 */
export function readCoverage(
  args: Readonly<Record<string, unknown>>,
  data: Readonly<Record<string, unknown>>,
  schema: LimitSchema | undefined,
  capped: boolean,
): ReadCoverage | null {
  const declared = asRecord(data.coverage);
  const rows = rowCount(data);
  if (rows === null && !declared) return null;
  const returned = wholeNumber(declared?.returned) ?? rows ?? 0;
  const limit = wholeNumber(declared?.limit) ?? effectiveLimit(args, schema);
  const declaredTotal = wholeNumber(declared?.total);
  // Reaching the limit means rows may be left behind, unless a count proves none are.
  const atLimit = limit !== null && returned >= limit && declaredTotal !== returned;
  const complete = declared?.complete !== false && !atLimit && !capped;
  const total = declaredTotal ?? (complete ? returned : null);
  const isSample =
    declared?.isSample === true || capped || (!complete && declared?.isSample !== false);
  return { complete, returned, total, isSample };
}

/**
 * The payload the model reads: the bounded payload plus `_coverage`, with the
 * partial-list note when the read is incomplete. A scalar payload is unchanged.
 */
export function withCoverage(
  payload: Record<string, unknown>,
  coverage: ReadCoverage | null,
): Record<string, unknown> {
  if (!coverage) return payload;
  const partial = coverage.isSample || !coverage.complete;
  return { ...payload, _coverage: partial ? { ...coverage, note: SAMPLE_NOTE } : coverage };
}
