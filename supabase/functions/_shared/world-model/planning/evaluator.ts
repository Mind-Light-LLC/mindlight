/**
 * Strategy evaluator — scores candidate actions against goals.
 *
 * The evaluator takes a candidate action, simulates it against the current
 * state using Phase 4 (deterministic) + Phase 5 (stochastic), then scores
 * the resulting state against the planning goals.
 *
 * Evaluation considers:
 *   1. Goal improvement (how much does the action advance our goals?)
 *   2. Risk assessment (how uncertain are the outcomes?)
 *   3. Effort efficiency (goal improvement per hour of effort)
 *   4. Time horizon alignment (does the action match the goal's timeframe?)
 *
 * The evaluator produces a ScoredAction that the planner uses to rank
 * and compose multi-step strategies.
 */

import type { WorldModelSnapshot } from '../domain/snapshot.ts';
import { simulate } from '../state/simulate.ts';
import { getStochasticOutlook } from '../dynamics/stochastic.ts';
import type { CandidateAction } from './actions.ts';
import type { PlanningGoal } from './goals.ts';
import { scoreSnapshot } from './goals.ts';

// ─── Evaluation Types ─────────────────────────────────────────────────────

/**
 * A scored action — the evaluator's output for a single candidate.
 */
export type ScoredAction = {
  /** The original candidate. */
  candidate: CandidateAction;
  /** Overall composite score (0-1). Higher = better strategy fit. */
  compositeScore: number;
  /** Goal delta: how much goal score improves if this action succeeds. */
  goalDelta: number;
  /** Per-goal score deltas. */
  goalDeltas: Map<string, number>;
  /** Risk-adjusted score (composite * (1 - risk penalty)). */
  riskAdjustedScore: number;
  /** Effort efficiency: goal delta per estimated hour. */
  efficiency: number;
  /** Risk level from Phase 5 predictions. */
  riskLevel: 'low' | 'moderate' | 'high';
  /** Data sufficiency for predictions. */
  dataSufficiency: 'insufficient' | 'minimal' | 'moderate' | 'strong';
  /** Human-readable evaluation narrative. */
  narrative: string;
};

// ─── Evaluation Engine ────────────────────────────────────────────────────

/**
 * Evaluate a single candidate action against a set of goals.
 *
 * Flow:
 *   1. Score the current snapshot against goals (baseline)
 *   2. Simulate the action (Phase 4 deterministic effects)
 *   3. Score the resulting snapshot against goals (post-action)
 *   4. Compute delta (improvement)
 *   5. Run Phase 5 stochastic outlook on resulting state for risk
 *   6. Compute efficiency (delta / effort)
 *   7. Build composite score
 */
export function evaluateAction(
  snapshot: WorldModelSnapshot,
  candidate: CandidateAction,
  goals: PlanningGoal[],
): ScoredAction {
  // Step 1: Baseline goal scores
  const baselineScores = scoreSnapshot(snapshot, goals);

  // Step 2: Simulate (deterministic)
  const simResult = simulate(snapshot, candidate.action);
  const postSnapshot = simResult.snapshot;

  // Step 3: Post-action goal scores
  const postScores = scoreSnapshot(postSnapshot, goals);

  // Step 4: Compute goal delta
  const goalDelta = postScores.overall - baselineScores.overall;
  const goalDeltas = new Map<string, number>();
  for (const goal of goals) {
    const pre = baselineScores.byGoal.get(goal.id) ?? 0;
    const post = postScores.byGoal.get(goal.id) ?? 0;
    goalDeltas.set(goal.id, post - pre);
  }

  // Step 5: Risk assessment via Phase 5
  const outlook = getStochasticOutlook(postSnapshot);
  const riskLevel = assessActionRisk(outlook.overallHealth, candidate);
  const dataSufficiency = inferDataSufficiency(outlook);

  // Step 6: Effort efficiency
  const effort = Math.max(1, candidate.estimatedEffort);
  const efficiency = goalDelta / effort;

  // Step 7: Composite score
  const riskPenalty = riskLevel === 'high' ? 0.4 : riskLevel === 'moderate' ? 0.15 : 0;
  const rawComposite = computeComposite(goalDelta, efficiency, candidate);
  const riskAdjustedScore = rawComposite * (1 - riskPenalty);

  // Build narrative
  const narrative = buildEvaluationNarrative(
    candidate,
    goalDelta,
    goalDeltas,
    goals,
    riskLevel,
    efficiency,
  );

  return {
    candidate,
    compositeScore: rawComposite,
    goalDelta,
    goalDeltas,
    riskAdjustedScore,
    efficiency,
    riskLevel,
    dataSufficiency,
    narrative,
  };
}

/**
 * Evaluate multiple candidates in batch.
 * Returns scored actions sorted by riskAdjustedScore (best first).
 */
export function evaluateActions(
  snapshot: WorldModelSnapshot,
  candidates: CandidateAction[],
  goals: PlanningGoal[],
): ScoredAction[] {
  const scored = candidates.map((c) => evaluateAction(snapshot, c, goals));
  scored.sort((a, b) => b.riskAdjustedScore - a.riskAdjustedScore);
  return scored;
}

// ─── Internal Helpers ─────────────────────────────────────────────────────

function assessActionRisk(
  overallHealth: 'strong' | 'moderate' | 'at_risk',
  candidate: CandidateAction,
): 'low' | 'moderate' | 'high' {
  // High effort actions in at-risk orgs are high risk
  if (overallHealth === 'at_risk' && candidate.estimatedEffort > 40) return 'high';
  if (overallHealth === 'at_risk') return 'moderate';

  // Actions with many prerequisites carry moderate risk
  if (candidate.prerequisites.length > 3) return 'moderate';

  // High-effort actions have moderate risk
  if (candidate.estimatedEffort > 60) return 'moderate';

  return 'low';
}

function inferDataSufficiency(
  outlook: ReturnType<typeof getStochasticOutlook>,
): 'insufficient' | 'minimal' | 'moderate' | 'strong' {
  let totalSufficiency = 0;
  let count = 0;

  for (const [, bundle] of outlook.predictions) {
    count++;
    switch (bundle.dataSufficiency) {
      case 'strong':
        totalSufficiency += 3;
        break;
      case 'moderate':
        totalSufficiency += 2;
        break;
      case 'minimal':
        totalSufficiency += 1;
        break;
      default:
        totalSufficiency += 0;
    }
  }

  if (count === 0) return 'insufficient';
  const avg = totalSufficiency / count;
  if (avg >= 2.5) return 'strong';
  if (avg >= 1.5) return 'moderate';
  if (avg >= 0.5) return 'minimal';
  return 'insufficient';
}

function computeComposite(
  goalDelta: number,
  efficiency: number,
  candidate: CandidateAction,
): number {
  // Normalize goal delta: map [-1, 1] to [0, 1]
  const normalizedDelta = (goalDelta + 1) / 2;

  // Normalize efficiency: cap at 0.01 per hour as "excellent"
  const normalizedEfficiency = Math.min(1, efficiency / 0.01);

  // Weight: delta matters most, efficiency is a tie-breaker
  const score = normalizedDelta * 0.7 + normalizedEfficiency * 0.3;

  // Small bonus for lower-effort actions (less organizational drag)
  const effortBonus = candidate.estimatedEffort < 20 ? 0.05 : 0;

  return Math.max(0, Math.min(1, score + effortBonus));
}

function buildEvaluationNarrative(
  candidate: CandidateAction,
  goalDelta: number,
  goalDeltas: Map<string, number>,
  goals: PlanningGoal[],
  riskLevel: string,
  efficiency: number,
): string {
  const parts: string[] = [];

  // Lead with action name and overall verdict
  const direction = goalDelta > 0.01 ? 'advances' : goalDelta < -0.01 ? 'hinders' : 'maintains';
  parts.push(`"${candidate.action.name}" ${direction} organizational goals.`);

  // Top benefiting goals
  const topGoals = goals
    .map((g) => ({ name: g.name, delta: goalDeltas.get(g.id) ?? 0 }))
    .filter((g) => g.delta > 0.005)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 2);

  if (topGoals.length > 0) {
    const goalNames = topGoals.map((g) => g.name).join(' and ');
    parts.push(`Strongest impact on: ${goalNames}.`);
  }

  // Risk and efficiency
  parts.push(`Risk: ${riskLevel}. Effort: ~${candidate.estimatedEffort}h.`);

  if (efficiency > 0.005) {
    parts.push('High efficiency — good return per hour invested.');
  } else if (efficiency < 0) {
    parts.push('Negative ROI — reconsider or reframe this action.');
  }

  return parts.join(' ');
}
