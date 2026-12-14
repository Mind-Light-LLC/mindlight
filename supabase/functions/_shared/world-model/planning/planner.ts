/**
 * Planner — the top-level planning primitive for Phase 6.
 *
 * The planner orchestrates:
 *   1. Goal assessment (where are we now?)
 *   2. Action generation (what could we do?)
 *   3. Strategy evaluation (which actions advance our goals?)
 *   4. Sequence composition (which multi-step paths are optimal?)
 *   5. Recommendation synthesis (what should we do first?)
 *
 * It produces a StrategicPlan — a ranked set of recommended actions
 * with projected outcomes, timelines, and confidence levels.
 *
 * Design: The planner uses greedy forward search (not full tree search)
 * because nonprofit planning has modest branching factor and the
 * stochastic dynamics make deep search unreliable. Instead it:
 *   - Generates candidates from current state
 *   - Evaluates and ranks them
 *   - Simulates top-K forward one step
 *   - Re-evaluates from each resulting state
 *   - Composes up to `horizon` steps into a strategy
 *
 * This is intentionally bounded: real nonprofits plan in 2-4 action
 * increments, not 20-step sequences.
 */

import type { WorldModelSnapshot } from '../domain/snapshot.ts';
import { simulate } from '../state/simulate.ts';
import type { PlanningGoal } from './goals.ts';
import { scoreSnapshot, createDefaultGoalSet } from './goals.ts';
import { generateAllCandidates } from './actions.ts';
import type { ScoredAction } from './evaluator.ts';
import { evaluateActions } from './evaluator.ts';

// ─── Plan Types ───────────────────────────────────────────────────────────

/**
 * A single step in a strategic plan.
 */
export type PlanStep = {
  /** Position in sequence (1-based). */
  order: number;
  /** The recommended action. */
  action: ScoredAction;
  /** Cumulative goal improvement up to this step. */
  cumulativeGoalDelta: number;
  /** What state looks like after this step (for narrative). */
  projectedState: {
    activePrograms: number;
    openGrants: number;
    recentDonations: number;
    teamSize: number;
  };
};

/**
 * A complete strategic plan.
 */
export type StrategicPlan = {
  /** When this plan was generated. */
  generatedAt: string;
  /** The nonprofit this plan is for. */
  nonprofitId: string;
  /** Goals this plan optimizes for. */
  goals: Array<{ id: string; name: string; weight: number; currentScore: number }>;
  /** Current overall goal score (baseline). */
  baselineScore: number;
  /** Projected overall goal score after executing the plan. */
  projectedScore: number;
  /** The ordered steps of the plan. */
  steps: PlanStep[];
  /** Alternative actions considered but not recommended. */
  alternatives: ScoredAction[];
  /** Overall confidence in the plan. */
  confidence: 'high' | 'moderate' | 'low';
  /** Data sufficiency across predictions. */
  dataSufficiency: 'insufficient' | 'minimal' | 'moderate' | 'strong';
  /** Human-readable strategic narrative. */
  narrative: string;
  /** Key risks identified across the plan. */
  risks: string[];
  /** Prerequisites that must be satisfied before execution. */
  prerequisites: string[];
};

/**
 * Configuration for the planner.
 */
export type PlannerConfig = {
  /** Maximum number of steps in the plan (default: 3). */
  maxSteps: number;
  /** How many top candidates to explore at each step (default: 5). */
  branchingFactor: number;
  /** Custom goals (default: createDefaultGoalSet()). */
  goals?: PlanningGoal[];
  /** Minimum score improvement to include a step (default: 0.001). */
  minDeltaThreshold: number;
};

const DEFAULT_CONFIG: PlannerConfig = {
  maxSteps: 3,
  branchingFactor: 5,
  minDeltaThreshold: 0.001,
};

// ─── Planner ──────────────────────────────────────────────────────────────

/**
 * Generate a strategic plan for the nonprofit.
 *
 * This is the main entry point for Phase 6 planning.
 * Takes the current state and produces an ordered set of recommended actions.
 */
export function generatePlan(
  snapshot: WorldModelSnapshot,
  config: Partial<PlannerConfig> = {},
): StrategicPlan {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const goals = cfg.goals ?? createDefaultGoalSet();
  const now = new Date().toISOString();

  // Step 1: Assess current state
  const baselineScores = scoreSnapshot(snapshot, goals);

  // Step 2: Generate and evaluate candidates
  const candidates = generateAllCandidates(snapshot);
  const scored = evaluateActions(snapshot, candidates, goals);

  // Step 3: Greedy forward planning
  const steps: PlanStep[] = [];
  const alternatives: ScoredAction[] = [];
  let currentSnapshot = snapshot;
  let cumulativeDelta = 0;

  for (let stepIdx = 0; stepIdx < cfg.maxSteps; stepIdx++) {
    // At each step, pick the best action from remaining candidates
    const stepCandidates =
      stepIdx === 0
        ? scored
        : evaluateActions(currentSnapshot, generateAllCandidates(currentSnapshot), goals);

    if (stepCandidates.length === 0) break;

    // Take the top action
    const best = stepCandidates[0];
    if (best.goalDelta < cfg.minDeltaThreshold && stepIdx > 0) break;

    // Simulate forward
    const simResult = simulate(currentSnapshot, best.candidate.action);
    currentSnapshot = simResult.snapshot;
    cumulativeDelta += best.goalDelta;

    // Record step
    steps.push({
      order: stepIdx + 1,
      action: best,
      cumulativeGoalDelta: cumulativeDelta,
      projectedState: extractStateMetrics(currentSnapshot),
    });

    // Record alternatives (positions 2-branchingFactor)
    if (stepIdx === 0) {
      alternatives.push(...stepCandidates.slice(1, cfg.branchingFactor));
    }
  }

  // Step 4: Assess overall plan quality
  const projectedScores = scoreSnapshot(currentSnapshot, goals);
  const confidence = assessPlanConfidence(scored, steps);
  const dataSufficiency = assessOverallDataSufficiency(scored);

  // Step 5: Collect risks and prerequisites
  const risks = collectRisks(steps);
  const prerequisites = collectPrerequisites(steps);

  // Step 6: Build narrative
  const narrative = buildPlanNarrative(
    baselineScores.overall,
    projectedScores.overall,
    steps,
    confidence,
    goals,
  );

  return {
    generatedAt: now,
    nonprofitId: snapshot.nonprofitId,
    goals: goals.map((g) => ({
      id: g.id,
      name: g.name,
      weight: g.weight,
      currentScore: baselineScores.byGoal.get(g.id) ?? 0,
    })),
    baselineScore: baselineScores.overall,
    projectedScore: projectedScores.overall,
    steps,
    alternatives,
    confidence,
    dataSufficiency,
    narrative,
    risks,
    prerequisites,
  };
}

/**
 * Generate a focused plan for a specific goal domain.
 */
export function generateFocusedPlan(
  snapshot: WorldModelSnapshot,
  focusDomain: string,
  config: Partial<PlannerConfig> = {},
): StrategicPlan {
  // Filter goals to prioritize the focused domain
  const allGoals = config.goals ?? createDefaultGoalSet();
  const focusedGoals = allGoals.map((g) => ({
    ...g,
    weight: g.domain === focusDomain ? g.weight * 2 : g.weight * 0.3,
  }));

  return generatePlan(snapshot, { ...config, goals: focusedGoals });
}

// ─── Internal Helpers ─────────────────────────────────────────────────────

function extractStateMetrics(snapshot: WorldModelSnapshot): PlanStep['projectedState'] {
  return {
    activePrograms: snapshot.programs.filter((p) => p.status === 'active').length,
    openGrants: snapshot.grants.filter(
      (g) => !['awarded', 'declined', 'dismissed'].includes(g.status),
    ).length,
    recentDonations: snapshot.donations.filter((d) => d.status === 'completed').length,
    teamSize: snapshot.team.filter((t) => t.status === 'active').length,
  };
}

function assessPlanConfidence(
  scored: ScoredAction[],
  steps: PlanStep[],
): 'high' | 'moderate' | 'low' {
  if (steps.length === 0) return 'low';

  // If top actions have wide spread in scores, less confident
  const topScores = scored.slice(0, 3).map((s) => s.riskAdjustedScore);
  const spread = topScores.length > 1 ? topScores[0] - topScores[topScores.length - 1] : 0;

  // High risk actions reduce confidence
  const highRiskSteps = steps.filter((s) => s.action.riskLevel === 'high').length;

  if (highRiskSteps > 1) return 'low';
  if (highRiskSteps === 1 || spread < 0.05) return 'moderate';
  return 'high';
}

function assessOverallDataSufficiency(
  scored: ScoredAction[],
): 'insufficient' | 'minimal' | 'moderate' | 'strong' {
  if (scored.length === 0) return 'insufficient';

  const sufficiencies = scored.slice(0, 5).map((s) => s.dataSufficiency);
  const scores: number[] = sufficiencies.map((s) => {
    switch (s) {
      case 'strong':
        return 3;
      case 'moderate':
        return 2;
      case 'minimal':
        return 1;
      default:
        return 0;
    }
  });
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;

  if (avg >= 2.5) return 'strong';
  if (avg >= 1.5) return 'moderate';
  if (avg >= 0.5) return 'minimal';
  return 'insufficient';
}

function collectRisks(steps: PlanStep[]): string[] {
  const risks = new Set<string>();

  for (const step of steps) {
    if (step.action.riskLevel === 'high') {
      risks.add(`Step ${step.order} ("${step.action.candidate.action.name}") carries high risk.`);
    }
    if (step.action.dataSufficiency === 'insufficient') {
      risks.add(`Step ${step.order} predictions based on sector averages only — limited org data.`);
    }
  }

  if (steps.length >= 3) {
    risks.add('Multi-step plan — later steps depend on earlier ones succeeding.');
  }

  return [...risks];
}

function collectPrerequisites(steps: PlanStep[]): string[] {
  const prereqs = new Set<string>();
  for (const step of steps) {
    for (const prereq of step.action.candidate.prerequisites) {
      prereqs.add(prereq);
    }
  }
  return [...prereqs];
}

function buildPlanNarrative(
  baselineScore: number,
  projectedScore: number,
  steps: PlanStep[],
  confidence: string,
  _goals: PlanningGoal[],
): string {
  const parts: string[] = [];

  // Overall direction
  const improvement = projectedScore - baselineScore;
  const pctImprovement = Math.round(improvement * 100);

  if (steps.length === 0) {
    return 'No high-value actions identified — the organization may be at an optimal state for current goals, or more data is needed to generate recommendations.';
  }

  parts.push(
    `This ${steps.length}-step plan projects a ${pctImprovement > 0 ? '+' : ''}${pctImprovement}% improvement in overall goal alignment (${Math.round(baselineScore * 100)}% → ${Math.round(projectedScore * 100)}%).`,
  );

  // Summarize steps
  const stepNames = steps.map((s) => `"${s.action.candidate.action.name}"`).join(' → ');
  parts.push(`Recommended sequence: ${stepNames}.`);

  // Total effort
  const totalEffort = steps.reduce((sum, s) => sum + s.action.candidate.estimatedEffort, 0);
  parts.push(`Estimated total effort: ~${totalEffort} hours.`);

  // Confidence statement
  if (confidence === 'high') {
    parts.push('Confidence: High — clear advantage over alternatives.');
  } else if (confidence === 'moderate') {
    parts.push('Confidence: Moderate — some uncertainty in outcomes.');
  } else {
    parts.push('Confidence: Low — limited data and/or high risk actions.');
  }

  return parts.join(' ');
}
