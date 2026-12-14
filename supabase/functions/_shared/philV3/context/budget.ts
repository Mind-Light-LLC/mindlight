/**
 * The numbers the context compiler is fed (Edge / Deno runtime).
 *
 * Every constant here is a `ration` under `.claude/rules/model-dependence.md`:
 * it prices context against the tier table in `providers/routing.ts` today and
 * says nothing about nonprofits. Declared in `scripts/audit/shim_registry.json`
 * as `context-compiler-turn-budget`, to be re-tuned when the tier table moves.
 *
 * Measured on prod 2026-09-01 (toolResultBudget.ts): median prompt 24,860
 * tokens, p90 37,257, one outlier at 360,491. The ceiling sits about twice the
 * p90 so an ordinary turn never loses a section, while the outlier class (a
 * prompt an order of magnitude past normal) is cut at assembly instead of being
 * paid for on every round.
 */

import type { ContextBudgetLimits } from './compiler.ts';
import { TURN_TOOL_RESULT_MAX_CHARS } from '../agent/toolResultBudget.ts';

/** The most input tokens one aware turn may assemble, every section included. */
export const TURN_INPUT_TOKEN_CEILING = 80_000 as const;

/** Output reserve when the caller names no `maxTokens`. */
export const DEFAULT_OUTPUT_RESERVE_TOKENS = 4_096 as const;

/**
 * Tool-result capacity held back for the reads the turn may still make. Derived
 * from the existing per-turn character ceiling rather than restated, so the two
 * cannot drift: 48,000 characters at ~4 per token.
 */
export const TOOL_RESULT_RESERVE_TOKENS = Math.ceil(TURN_TOOL_RESULT_MAX_CHARS / 4);

/** The limits for one turn, given the reply size the selected tier was asked for. */
export function turnBudgetLimits(maxTokens?: number): ContextBudgetLimits {
  const output =
    typeof maxTokens === 'number' && Number.isFinite(maxTokens) && maxTokens > 0
      ? Math.ceil(maxTokens)
      : DEFAULT_OUTPUT_RESERVE_TOKENS;
  return {
    inputCeiling: TURN_INPUT_TOKEN_CEILING,
    outputReserve: output,
    toolResultReserve: TOOL_RESULT_RESERVE_TOKENS,
  };
}
