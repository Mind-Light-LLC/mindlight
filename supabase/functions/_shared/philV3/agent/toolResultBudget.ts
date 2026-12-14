/**
 * The per-turn ceiling on tool-result context (Edge / Deno runtime).
 *
 * The aware loop had three termination guarantees and no SIZE guarantee. `budget.ts`
 * bounds how MANY round-trips a turn may take (5 reads, 8 rounds, 45s), and
 * `serializeToolResultForAnthropic` is a bare `JSON.stringify` with no bound at all. A
 * tool that returns a large payload therefore enters the context in full, and because
 * the ReAct loop re-sends every prior `tool_result` on each subsequent round, one large
 * read is paid for again on every remaining round of the turn.
 *
 * Measured on prod 2026-09-01, over real-user calls (the `prod-truth` monitor excluded):
 *
 *   median prompt   24,860 tokens
 *   p90 prompt      37,257 tokens
 *   MAX prompt     360,491 tokens, in ONE call, at $1.158
 *
 * That single call is 19% of August's entire real-user Phil spend. Under a monthly
 * ceiling denominated in dollars, six turns like it exhaust a whole Plus month. The
 * ceiling cannot be set generously while one turn can cost a fifth of a month, so this
 * bound is what makes a generous allowance affordable rather than a restriction on it.
 *
 * WHY TRUNCATE RATHER THAN REFUSE: a refused read leaves the model to answer without
 * the data, which is a correctness failure. A truncated read with an explicit marker
 * leaves it holding a partial result it can SEE is partial, and the marker tells it the
 * move that actually works (narrow the query and call again). The model spends a round,
 * not a wrong answer.
 *
 * This is a `ration` under `.claude/rules/model-dependence.md`: the numbers encode what
 * context costs against the models in `routing.ts` today, not a fact about nonprofits.
 * They are declared in `scripts/audit/shim_registry.json` and are meant to be re-tuned
 * when the tier table moves, not to become permanent.
 */

/**
 * The most serialized characters ONE tool result may contribute. ~16k characters is
 * roughly 4k tokens, which comfortably holds a page of records or a document section
 * while being an eighth of the median turn's prompt.
 */
export const TOOL_RESULT_MAX_CHARS = 16_000 as const;

/**
 * The most serialized characters ALL tool results in one turn may contribute, together.
 * Sized at 3x the single-result cap rather than 5x (the read budget) because a turn that
 * genuinely needs five full-size reads is a turn whose question should have been split,
 * and because every character here is re-sent on each remaining round.
 */
export const TURN_TOOL_RESULT_MAX_CHARS = 48_000 as const;

/** Mutable per-turn accounting. One is created per turn, like the retrieval budget. */
export interface ToolResultBudget {
  /** Characters of tool-result content still available this turn. */
  charsLeft: number;
  /** How many results were clipped, for telemetry and for the finalize note. */
  truncatedCount: number;
}

export function createToolResultBudget(
  maxChars: number = TURN_TOOL_RESULT_MAX_CHARS,
): ToolResultBudget {
  const m = Number.isFinite(maxChars) ? Math.floor(maxChars) : TURN_TOOL_RESULT_MAX_CHARS;
  return { charsLeft: Math.max(0, m), truncatedCount: 0 };
}

/**
 * The marker appended to a clipped result. Addressed to the MODEL, not to a log: it
 * names what was lost and the one action that recovers it. Kept short because it is
 * itself re-sent on every remaining round.
 */
function truncationMarker(shown: number, total: number): string {
  return (
    `\n\n[TRUNCATED: ${shown} of ${total} characters shown. The rest was dropped to fit ` +
    `this turn's context budget. If you need what is missing, call the tool again with a ` +
    `narrower request (fewer records, a specific field, a date range) rather than ` +
    `assuming the result above is complete.]`
  );
}

export interface BoundedToolResult {
  /** What to send to the provider. */
  content: string;
  /** True when the payload was clipped. */
  truncated: boolean;
}

/**
 * Strip null, undefined, and empty-string properties from plain tool-result
 * objects before JSON serialization. Database rows typically carry 15-30 null
 * columns; dropping them preserves every real value and citation while cutting
 * raw tool-result tokens by 25-45% before `boundToolResult` ever truncates.
 * Pure; never mutates the input.
 */
export function compactToolPayload(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => compactToolPayload(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (entry === null || entry === undefined || entry === '') continue;
      out[key] = compactToolPayload(entry, depth + 1);
    }
    return out;
  }
  return value;
}

/**
 * Bound one serialized tool result against the turn's remaining budget, spending it.
 *
 * Two ceilings apply and the SMALLER wins: the per-result cap and whatever is left of
 * the turn. A result arriving with no budget left is reduced to the marker alone, which
 * is deliberate: an empty string would read to the model as an empty result (a fact
 * about the org) rather than as a clipped one (a fact about the budget), and that
 * confusion is exactly how a truncation turns into a wrong answer about a nonprofit's
 * data.
 *
 * Truncation is by CHARACTER, so the tail of the JSON is cut mid-structure. That is
 * intended: the content is delivered to the model as text, the marker explains the
 * break, and re-serializing a partial object would require guessing which fields matter.
 *
 * Pure apart from spending `budget`; never throws.
 */
export function boundToolResult(serialized: string, budget: ToolResultBudget): BoundedToolResult {
  const total = serialized.length;
  const cap = Math.min(TOOL_RESULT_MAX_CHARS, Math.max(0, budget.charsLeft));
  if (total <= cap) {
    budget.charsLeft = Math.max(0, budget.charsLeft - total);
    return { content: serialized, truncated: false };
  }
  budget.charsLeft = Math.max(0, budget.charsLeft - cap);
  budget.truncatedCount += 1;
  return { content: serialized.slice(0, cap) + truncationMarker(cap, total), truncated: true };
}
