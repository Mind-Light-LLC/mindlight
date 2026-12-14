/**
 * Records consulted: the receipt half that `retrieved` cannot give.
 *
 * `retrieved` is the CITATION set: one typed source per id-bearing row for the
 * verbs in `CITABLE_ROW_SPECS`, and a single coarse `citation: null` line for
 * everything else. So a turn that read four grant applications through
 * `list_grant_applications` shows one line and no titles there, and a receipt
 * built from it would say the model consulted one thing. The rows the model
 * actually saw are on the read tool's PAYLOAD, which is what this module counts.
 * It never extends `CITABLE_ROW_SPECS` (that changes what Phil may CLAIM, a
 * different contract) and it never carries row text: a count per call, in call
 * order, is all the envelope needs to say "Phil read N records from X".
 *
 * Structural, not per-verb: every array of objects on the payload is a row set,
 * the same walk `recordsFromPayload` in clarifyGrounding.ts uses, so a verb added
 * later is counted without touching this file. A payload with no row set (a
 * summary verb such as `get_burn_summary`) counts as one record when the call
 * succeeded: the model consulted one summary. Pure, no I/O, no em dashes.
 */

/** One read this turn: which tool, and how many records its payload carried. */
export interface RecordConsulted {
  /** The tool name as offered to the model (`list_awarded_grants`). */
  tool: string;
  /** Rows the payload fed back, capped at `MAX_ROWS_COUNTED`; 0 for a failed read. */
  records: number;
}

/** Cap per call, so a pathological payload cannot inflate the receipt. */
export const MAX_ROWS_COUNTED = 500;
/** Cap on entries per turn, matching the loop's own bounded tool budget. */
export const MAX_RECORDS_CONSULTED = 64;

/**
 * Count the rows a read payload fed back to the model. Arrays of objects on the
 * top-level payload are row sets; anything else (scalars, nested strings, a
 * `summary` object) is context, and a successful call with no row set counts as
 * one consulted record so a summary read is never reported as "read nothing".
 */
export function countRecordsInPayload(payload: unknown, ok = true): number {
  if (!ok) return 0;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return 1;
  let rows = 0;
  let sawRowSet = false;
  for (const value of Object.values(payload as Record<string, unknown>)) {
    if (!Array.isArray(value)) continue;
    for (const row of value) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      sawRowSet = true;
      rows += 1;
      if (rows >= MAX_ROWS_COUNTED) return MAX_ROWS_COUNTED;
    }
  }
  return sawRowSet ? rows : 1;
}

/**
 * Append one consulted-records entry, bounded. Returns the same array for
 * chaining convenience; a full receipt drops the newest entry rather than the
 * oldest, so the first reads (the grounding stage) are never lost.
 */
export function pushRecordConsulted(
  into: RecordConsulted[],
  tool: string,
  payload: unknown,
  ok = true,
): RecordConsulted[] {
  if (into.length >= MAX_RECORDS_CONSULTED) return into;
  const name = typeof tool === 'string' ? tool.trim() : '';
  if (name.length === 0) return into;
  into.push({ tool: name, records: countRecordsInPayload(payload, ok) });
  return into;
}

/** Total records across a receipt, for a one-line summary. */
export function totalRecordsConsulted(entries: readonly RecordConsulted[]): number {
  let total = 0;
  for (const entry of entries) total += entry.records;
  return total;
}
