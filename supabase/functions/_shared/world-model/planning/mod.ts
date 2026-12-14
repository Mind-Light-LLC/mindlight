/**
 * Planning layer — Phase 6 of the world-model library.
 *
 * Provides goal-directed planning over the S/A/P framework:
 *   - Goals: what the nonprofit optimizes for
 *   - Action generators: candidate actions from current state
 *   - Evaluator: score actions against goals using Phase 4+5
 *   - Planner: multi-step strategy search and recommendation
 *
 * Usage: import { generatePlan, createDefaultGoalSet } from this barrel.
 *
 * The specifier is deliberately not written as a quoted path. The sibling
 * dynamics barrel carried one, and because the Supabase CLI's import
 * scanner reads comments as code it followed the example into a path that
 * does not exist and broke `supabase start` repo-wide. See the header of
 * ../dynamics/mod.ts.
 *
 *   const plan = generatePlan(snapshot);
 *   // plan.steps[0].action.candidate.action.name → "Submit grant for Youth"
 */

// Goals
export {
  createGrantWinRateGoal,
  createRevenueGrowthGoal,
  createDonorRetentionGoal,
  createProgramGrowthGoal,
  createSustainabilityGoal,
  createCapacityGoal,
  createDefaultGoalSet,
  scoreSnapshot,
} from './goals.ts';
export type { GoalDomain, PlanningHorizon, PlanningGoal } from './goals.ts';

// Action generators
export {
  generateGrantActions,
  generateDonorActions,
  generateCampaignActions,
  generateProgramActions,
  generateCapacityActions,
  generateAllCandidates,
} from './actions.ts';
export type { ActionCategory, CandidateAction } from './actions.ts';

// Strategy evaluator
export { evaluateAction, evaluateActions } from './evaluator.ts';
export type { ScoredAction } from './evaluator.ts';

// Planner
export { generatePlan, generateFocusedPlan } from './planner.ts';
export type { PlanStep, StrategicPlan, PlannerConfig } from './planner.ts';
