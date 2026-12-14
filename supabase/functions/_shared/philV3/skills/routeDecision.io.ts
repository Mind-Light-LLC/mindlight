/**
 * Phil route-decision record (Edge / Deno runtime).
 *
 * WHY THIS EXISTS, measured 2026-09-07 against prod: 28 skills are registered,
 * 17 have NEVER fired, and `assist` took 1,113 of 1,200 turns (92.75%). Nothing
 * anywhere recorded WHY. `phil_turns.skill` stores the winner and only the
 * winner, so "the finance skills never run" was observable while "what did
 * `finance_health.match()` say about the turn that should have reached it" was
 * not answerable at all, for any turn, ever.
 *
 * `route()` is a first-match-wins scan in registration order, so the winner is
 * only half the story: the interesting half is the ORDERED SET OF SKILLS THAT
 * DECLINED before it. This module is the shape of that record.
 *
 * PURE. No I/O, no DB, no clock, no provider. The registry reports a decision
 * through an injected sink; the phil audit sink is what actually persists it,
 * onto the `phil.turn` row's `metadata` that already exists. No new table, no
 * new audit action, no migration, and no extra row per turn.
 *
 * BOUNDED ON PURPOSE. `considered` is capped and skill names only. A route
 * record must never carry the user's question or any org content: it lands in
 * an audit row that is read by operators looking at routing, not at people.
 *
 * No `any`. No em dashes. Strict mode.
 */

/** How the winning skill was chosen, or why there was no winner. */
export type PhilRouteVia =
  /** An explicit `/token` claimed the turn, outranking every keyword predicate. */
  | 'slash'
  /** The first skill whose `match()` returned true, in registration order. */
  | 'match'
  /** No skill matched. The loop emits a clarify envelope. */
  | 'none';

/**
 * One turn's routing decision.
 *
 * `considered` is every skill whose `match()` was CALLED AND RETURNED FALSE,
 * in the order it was asked, ending just before the winner. On a `slash`
 * decision it is empty, because the scan never ran. On a `none` decision it is
 * every registered skill, which is the case worth alerting on.
 */
export interface PhilRouteDecision {
  via: PhilRouteVia;
  /** Winning skill name, or null when nothing matched. */
  matched: string | null;
  /** Skills that declined, in evaluation order. Capped; see `ROUTE_CONSIDERED_CAP`. */
  considered: string[];
  /** True when `considered` was truncated by the cap. */
  truncated: boolean;
  /** The slash token that claimed the turn, when `via` is 'slash'. */
  slashToken: string | null;
}

/**
 * Cap on recorded decliners. The registry holds 28 skills today, so this holds
 * the whole scan with headroom while bounding an audit row if the registry
 * grows. Truncation is REPORTED (`truncated`) rather than silent, because a
 * quietly clipped list is how a routing analysis reaches a confident wrong
 * conclusion.
 */
export const ROUTE_CONSIDERED_CAP = 64 as const;

/** Longest skill name kept. Names are identifiers; this only guards a bad one. */
const NAME_MAX_CHARS = 64;

/** Longest slash token kept, so an arbitrary user string cannot ride along. */
const TOKEN_MAX_CHARS = 64;

/** Trim and bound a name. Empty stays empty so the caller can drop it. */
function boundedName(raw: string): string {
  const t = raw.trim();
  return t.length <= NAME_MAX_CHARS ? t : t.slice(0, NAME_MAX_CHARS);
}

/**
 * Build the record for a scan that produced a winner (or produced nothing).
 * Pure and total: an empty `matched` is normalized to the `none` decision, so
 * a caller cannot construct a record claiming a winner it does not have.
 */
export function buildRouteDecision(
  matched: string | null,
  considered: readonly string[],
): PhilRouteDecision {
  const kept: string[] = [];
  let truncated = false;
  for (const name of considered) {
    const bounded = boundedName(name);
    if (bounded.length === 0) continue;
    if (kept.length >= ROUTE_CONSIDERED_CAP) {
      truncated = true;
      break;
    }
    kept.push(bounded);
  }
  const winner = matched === null ? null : boundedName(matched);
  const hasWinner = winner !== null && winner.length > 0;
  return {
    via: hasWinner ? 'match' : 'none',
    matched: hasWinner ? winner : null,
    considered: kept,
    truncated,
    slashToken: null,
  };
}

/**
 * Build the record for a turn claimed by an explicit `/token`. `considered` is
 * empty by construction: the scan never ran, and recording the registry's
 * contents here would misreport skills as having declined when none was asked.
 */
export function buildSlashRouteDecision(matched: string, slashToken: string): PhilRouteDecision {
  const token = slashToken.trim();
  return {
    via: 'slash',
    matched: boundedName(matched),
    considered: [],
    truncated: false,
    slashToken: token.length === 0 ? null : token.slice(0, TOKEN_MAX_CHARS),
  };
}

/**
 * The sink the registry reports through. Synchronous and expected never to
 * throw; the registry guards it anyway, because telemetry may not cost a turn.
 */
export type PhilRouteDecisionSink = (decision: PhilRouteDecision) => void;

// WAVE4-COMPAT: remove in W4-C1
export type PhilV3RouteDecision = PhilRouteDecision;
