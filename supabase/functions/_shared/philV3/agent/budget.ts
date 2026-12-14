/**
 * Phil aware-agent retrieval budget (Edge / Deno runtime). Slice 2.3.
 *
 * The two termination guarantees of the ReAct loop, at ONE tunable edit point:
 *
 *   1. The IN-TURN RETRIEVAL BUDGET. `DEFAULT_RETRIEVAL_READS` (N = 5) caps how
 *      many world-model READ invocations the model may make in a single turn. It
 *      covers multi-source asks (programs + finance + donations + knowledge)
 *      without unbounded fan-out. The baseline perceive pre-fetch does NOT count
 *      against it (it always runs once, cheap, in the loop's caller). When the
 *      budget is spent, a further read tool-call is refused with a bounded note
 *      instructing the model to answer with what it has, rather than executed.
 *
 *   2. The HARD LOOP CAP. `HARD_LOOP_CAP` (8 total model round-trips) is the
 *      default ceiling that forces finalization on ordinary turns even under
 *      pathological tool-calling. Bulk document-intake turns elevate to
 *      `DOCUMENT_INTAKE_LOOP_CAP` (24 rounds) with `DOCUMENT_INTAKE_ACTION_STAGES`
 *      (20 stages) and `DOCUMENT_INTAKE_RETRIEVAL_READS` (12 reads) so multi-record
 *      audits, budgets, and Form 990s can resolve existing entities and stage every
 *      record cleanly while still terminating deterministically.
 *
 *   3. The WALL-CLOCK DEADLINE. `TURN_WALL_CLOCK_MS` (90 s) forces the same
 *      bounded finalize path before a new provider round if a turn is out of
 *      wall-clock budget, even when the loop cap has not been reached yet.
 *
 * `PHIL_TURN_BUDGET` below is the ONE source of truth for every time limit on a
 * Phil turn, from the GPU wake to the browser. Each layer reads it here or, when
 * it cannot import Deno code, mirrors it and a test pins the copy to this file.
 *
 * Pure: no I/O, no provider, no `any`, no em dashes. These numbers are tunable by
 * eval and live only here.
 */

import type { RetrievalBudget } from './types.ts';

/**
 * The default number of in-turn world-model READ calls permitted per turn. The
 * baseline perceive pre-fetch is separate and free. 5 covers the common
 * multi-source day-one asks (programs + finance + donations + grants + knowledge)
 * without letting the model fan out unbounded.
 */
export const DEFAULT_RETRIEVAL_READS = 5 as const;

/**
 * The default number of governed ACTION stages permitted per turn (slice 2.4 / A0). A
 * stage builds a `TaskActionV1` for human approval; it never executes a write.
 */
export const DEFAULT_ACTION_STAGES = 3 as const;

/**
 * Default ceiling on model round-trips in one ordinary turn. Forces finalization even
 * if the model keeps requesting tools after the read budget is exhausted.
 */
export const HARD_LOOP_CAP = 8 as const;

/** In-turn READ ceiling for cross-pillar document-intake and workspace-staging turns. */
export const DOCUMENT_INTAKE_RETRIEVAL_READS = 12 as const;

/** Governed ACTION stage ceiling for cross-pillar document-intake turns (up to 20 cards). */
export const DOCUMENT_INTAKE_ACTION_STAGES = 20 as const;

/** Model round-trip ceiling for cross-pillar document-intake turns. */
export const DOCUMENT_INTAKE_LOOP_CAP = 24 as const;

/**
 * Every time limit on one Phil turn, in milliseconds (approved 2026-11-29: 90 s
 * full turns, 30 s quick ones, up to 180 s for a cold GPU wake).
 */
export const PHIL_TURN_BUDGET = Object.freeze({
  fullTurnMs: 90_000,
  quickTurnMs: 30_000,
  coldWakeMs: 180_000,
  stillWorkingAfterMs: 10_000,
  keepaliveIntervalMs: 15_000,
  clientIdleMs: 45_000,
  clientTotalMs: 300_000,
  recoveryPollMs: 3_000,
  smsDeferredMs: 135_000,
});

/** Default wall-clock budget for a single aware turn (`PHIL_TURN_BUDGET.fullTurnMs`). */
export const TURN_WALL_CLOCK_MS: number = PHIL_TURN_BUDGET.fullTurnMs;

/**
 * Construct a fresh retrieval budget for a turn. Defaults to
 * `DEFAULT_RETRIEVAL_READS` and `DEFAULT_ACTION_STAGES`; non-finite or negative
 * overrides floor neatly so loop guards always hold.
 */
export function createRetrievalBudget(
  reads: number = DEFAULT_RETRIEVAL_READS,
  actions: number = DEFAULT_ACTION_STAGES,
): RetrievalBudget {
  const r = Number.isFinite(reads) ? Math.floor(reads) : DEFAULT_RETRIEVAL_READS;
  const a = Number.isFinite(actions) ? Math.floor(actions) : DEFAULT_ACTION_STAGES;
  return { readsLeft: Math.max(0, r), actionsLeft: Math.max(0, a) };
}

/** Fresh retrieval + staging budget sized for cross-pillar document intake (`12` reads, `20` stages). */
export function createDocumentIntakeBudget(): RetrievalBudget {
  return createRetrievalBudget(DOCUMENT_INTAKE_RETRIEVAL_READS, DOCUMENT_INTAKE_ACTION_STAGES);
}

/** True when at least one in-turn read remains. Pure read of the budget. */
export function hasReadsLeft(budget: RetrievalBudget): boolean {
  return budget.readsLeft > 0;
}

/** Spend one in-turn read without mutating the argument or touching `actionsLeft`. */
export function spendRead(budget: RetrievalBudget): RetrievalBudget {
  return {
    readsLeft: Math.max(0, budget.readsLeft - 1),
    actionsLeft: budget.actionsLeft,
  };
}

/** True when at least one in-turn action stage remains. Pure read of the budget. */
export function hasActionsLeft(budget: RetrievalBudget): boolean {
  return budget.actionsLeft > 0;
}

/** Spend one in-turn action stage without mutating the argument or touching `readsLeft`. */
export function spendAction(budget: RetrievalBudget): RetrievalBudget {
  return {
    readsLeft: budget.readsLeft,
    actionsLeft: Math.max(0, budget.actionsLeft - 1),
  };
}
