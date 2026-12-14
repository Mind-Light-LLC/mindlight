/**
 * Dynamics layer barrel — learned dynamics (stochastic shell) for Phase 5.
 *
 * This module implements the "P" in S/A/P: the probability model that
 * predicts uncertain outcomes the deterministic transition function cannot.
 *
 * Architecture (WorMI-aligned):
 *   - priors.ts: Sector-wide base rates ("prototypes" in WorMI terms)
 *   - evidence.ts: Org-specific signal extraction ("observations")
 *   - bayesian.ts: Conjugate updating ("adaptation" / "meta-learning")
 *   - predictors.ts: Domain-specific prediction pipelines
 *   - stochastic.ts: Full stochastic simulation (extends Phase 4)
 *
 * Usage: import { simulateStochastic, getStochasticOutlook, predictAll }
 * from this barrel. Working example: phil-v3/lib/cognizePort.ts
 *
 * The import path is deliberately NOT written out as a quoted specifier.
 * It used to name a sibling "dynamics/mod.ts" path, which is correct
 * from the PARENT directory and wrong from this file, and the Supabase
 * CLI's import scanner does not distinguish comments from code: it
 * followed the example, resolved it to dynamics/dynamics/mod.ts, and
 * `supabase start` failed for the whole repo with a missing-file error
 * that named a path nobody had ever written. Found 2026-08-15, when the
 * local sandbox was first stood up and could not boot.
 *
 *   // Predict impact of a specific action
 *   const result = simulateStochastic(snapshot, action);
 *
 *   // Get overall trajectory outlook (no action)
 *   const outlook = getStochasticOutlook(snapshot);
 *
 *   // Run all predictors independently
 *   const predictions = predictAll(snapshot);
 */

// Sector priors (base rates)
export {
  SECTOR_PRIOR_CATALOG,
  getPriorsByDomain,
  getPriorById,
  selectApplicablePrior,
  priorMean,
  priorVariance,
  priorConfidence,
} from './priors.ts';
export type {
  DomainPrior,
  PriorDistribution,
  BetaPrior,
  GammaPrior,
  LogNormalPrior,
  PredictionDomain,
  PriorCondition,
} from './priors.ts';

// Evidence extraction
export {
  extractGrantEvidence,
  extractDonorEvidence,
  extractCampaignEvidence,
  extractProgramEvidence,
  extractAllEvidence,
} from './evidence.ts';
export type {
  Evidence,
  BinomialEvidence,
  PoissonEvidence,
  LogScaleEvidence,
  EvidenceObservation,
} from './evidence.ts';

// Bayesian updating (meta-learning core)
export { updatePrior, updatePriorWithOutcome, evidenceTrialCount } from './bayesian.ts';
export type { Prediction, PosteriorResult, WeightedOutcomeUpdate } from './bayesian.ts';

// Realized-outcome adapter (Wave 1 continual loop: outcomes into the posterior)
export {
  outcomeFeedbackToObservation,
  outcomeFeedbackToObservations,
  OUTCOME_RATE_PSEUDO_TRIALS,
  LEARNING_WEIGHT_BY_LEVEL,
} from './outcomes.ts';
export type { OutcomeObservation, OutcomeMappingOptions } from './outcomes.ts';

// Domain predictors
export {
  predictGrantOutcomes,
  predictDonorBehavior,
  predictCampaignPerformance,
  predictProgramTrajectory,
  predictAll,
} from './predictors.ts';
export type { PredictorResult, PredictionBundle } from './predictors.ts';

// Stochastic simulation (Phase 5 top-level API)
export { simulateStochastic, getStochasticOutlook } from './stochastic.ts';
export type {
  StochasticSimulationResult,
  ProbabilisticOutcome,
  Scenario,
  MetricImpact,
} from './stochastic.ts';
