/**
 * Bounded read-tool payloads (Edge / Deno runtime).
 *
 * THE LEAK THIS CLOSES. `buildRunner` in `readTools.ts` returned the capability's
 * `result.data` verbatim as the tool payload. That payload is pushed onto the turn
 * history as a `tool_result` block and RE-SENT on every subsequent round of the
 * ReAct loop, so one unbounded read is not paid for once: it is paid for once per
 * remaining round, up to `HARD_LOOP_CAP`. Measured prod turns average 12.4k input
 * tokens against 138 output, and input is ~95% of the bill, so an uncapped roster
 * read is one of the largest compressible costs in a turn.
 *
 * WHY A CAP IS SAFE HERE AND SILENCE IS NOT. Truncating a row list changes what the
 * model can see, and a model that cannot tell a truncated list from a complete one
 * will state "you have 12 programs" when it read 12 of 300. So a bounded payload
 * SAYS it is bounded: `_truncated` names each capped field with what was shown and
 * what exists. That is the difference between a smaller context and a wrong answer.
 *
 * ABSENT MEANS BYTE-IDENTICAL. A payload already inside both caps is returned with
 * its own object identity and no `_truncated` key, so every existing read behaves
 * exactly as before and only oversized payloads change shape.
 *
 * Citations are NOT affected. `mapResultToSources` reads `result` directly and keeps
 * its own `MAX_CITATIONS_PER_READ` bound, so a row dropped from the payload can
 * still be cited if it was already inside the citation cap. That asymmetry is
 * deliberate: a citation is an id, a payload row is prose.
 *
 * Pure: no I/O, no provider, no clock, no `any`, no em dashes.
 */

/** Max rows retained per array field in one read payload. */
export const MAX_PAYLOAD_ROWS = 25;

/** Max serialized payload size, in characters, after row capping. */
export const PAYLOAD_JSON_MAX = 6000;

/** One capped field, named so the model knows the list is partial. */
export interface PayloadTruncation {
  /** The `data` key that was capped. */
  readonly field: string;
  /** How many rows survived into the payload. */
  readonly shown: number;
  /** How many rows the capability actually returned. */
  readonly total: number;
}

/** Serialized length of a value, or Infinity when it cannot be serialized. */
function serializedLength(value: unknown): number {
  try {
    return JSON.stringify(value)?.length ?? Infinity;
  } catch {
    return Infinity;
  }
}

/**
 * Bound one capability `data` object for use as a tool payload.
 *
 * Two passes, in order:
 *   1. ROW CAP. Every top-level array is capped to `MAX_PAYLOAD_ROWS`.
 *   2. SIZE CAP. If the result still serializes above `PAYLOAD_JSON_MAX`, the
 *      arrays are halved repeatedly (largest first) until it fits or every array
 *      is down to a single row. A scalar-only payload that is still too large is
 *      returned as-is rather than mangled: dropping scalar fields would silently
 *      remove the answer, and no such payload has been observed.
 *
 * Returns the input object itself when nothing was capped, so an in-bounds read is
 * unchanged down to object identity.
 */
export function boundReadPayload(data: Record<string, unknown>): Record<string, unknown> {
  // Defensive runtime guard: the declared type is an object bag, but the value comes
  // from a capability handler. An array or a null carries no named row lists to cap
  // and no place to record a truncation note, so it is returned untouched.
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return data;

  const source: Record<string, unknown> = data;
  const truncations: PayloadTruncation[] = [];
  const out: Record<string, unknown> = {};
  // Track the arrays so the size pass can shrink them without re-walking.
  const arrayFields: string[] = [];
  const totals = new Map<string, number>();

  for (const [key, value] of Object.entries(source)) {
    if (Array.isArray(value)) {
      arrayFields.push(key);
      totals.set(key, value.length);
      out[key] = value.length > MAX_PAYLOAD_ROWS ? value.slice(0, MAX_PAYLOAD_ROWS) : value;
    } else {
      out[key] = value;
    }
  }

  // Pass 2: shrink the largest surviving array until the payload fits.
  while (serializedLength(out) > PAYLOAD_JSON_MAX) {
    let widest = '';
    let widestLen = 1;
    for (const key of arrayFields) {
      const rows = out[key];
      if (Array.isArray(rows) && rows.length > widestLen) {
        widest = key;
        widestLen = rows.length;
      }
    }
    // Every array is down to one row (or there are none): stop rather than strip
    // scalar fields, which is where the actual answer usually lives.
    if (widest === '') break;
    out[widest] = (out[widest] as unknown[]).slice(0, Math.floor(widestLen / 2));
  }

  for (const key of arrayFields) {
    const total = totals.get(key) ?? 0;
    const shown = Array.isArray(out[key]) ? (out[key] as unknown[]).length : 0;
    if (shown < total) truncations.push({ field: key, shown, total });
  }

  if (truncations.length === 0) return data;
  return { ...out, _truncated: truncations };
}
