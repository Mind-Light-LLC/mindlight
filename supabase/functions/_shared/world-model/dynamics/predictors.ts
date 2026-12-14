/**
 * Domain-specific predictors — the user-facing prediction layer.
 *
 * Each predictor combines:
 *   1. A sector prior (base rate from the nonprofit sector)
 *   2. Org-specific evidence (extracted from the snapshot)
 *   3. Bayesian updating (prior × evidence → posterior)
 *
 * The result is a contextualized prediction Phil can use to answer
 * "what's likely to happen" questions:
 *   - "What are our chances on the Ford grant?"
 *   - "Will our spring campaign hit its goal?"
 *   - "How many donors will we retain this year?"
 *
 * This is Phase 5's primary value: moving Phil from "I don't know,
 * that's uncertain" to "Based on sector data and your history, here's
 * what's likely (with confidence bounds)."
 */

import type { WorldModelSnapshot } from '../domain/snapshot.ts';
import type { PredictionDomain } from './priors.ts';
import { getPriorsByDomain, priorMean } from './priors.ts';
import {
  extractGrantEvidence,
  extractDonorEvidence,
  extractCampaignEvidence,
  extractProgramEvidence,
} from './evidence.ts';
import type { Prediction } from './bayesian.ts';
import type { OutcomeObservation } from './outcomes.ts';
import {
  applyEvidenceToPrior,
  assessDataSufficiency,
  buildCampaignSummary,
  buildDonorSummary,
  buildGrantSummary,
  buildProgramSummary,
  generateCampaignInsight,
  generateDonorInsight,
  generateGrantInsight,
  interpretCampaignGoal,
  interpretDonorRetention,
  interpretGrantAwardRate,
} from './predictorSupport.ts';

// ─── Predictor Result Types ───────────────────────────────────────────────

/**
 * A complete prediction result that Phil can present to the user.
 * Includes the numeric prediction, its justification, and actionable insight.
 */
export type PredictorResult = {
  /** Identifier of the prediction. */
  id: string;
  /** Human-readable label. */
  label: string;
  /** The prediction domain. */
  domain: PredictionDomain;
  /** Core prediction with bounds. */
  prediction: Prediction;
  /** What sector prior was used as the starting point. */
  sectorBaseline: { priorId: string; mean: number };
  /** Org-specific evidence that shifted the prediction. */
  evidenceUsed: Array<{ description: string; recencyWeight: number }>;
  /** Human-readable interpretation for Phil to communicate. */
  interpretation: string;
  /** Actionable insight — what the org could do to improve this number. */
  insight: string | null;
};

/**
 * A prediction bundle — all predictions for a domain in one call.
 */
export type PredictionBundle = {
  domain: PredictionDomain;
  predictions: PredictorResult[];
  /** Overall data sufficiency — does the org have enough history? */
  dataSufficiency: 'insufficient' | 'minimal' | 'moderate' | 'strong';
  /** Summary text for Phil. */
  summary: string;
};

// ─── Grant Predictor ──────────────────────────────────────────────────────

/**
 * Predict grant-related outcomes for the org.
 * - Award probability for pending/submitted grants
 * - Expected award amounts
 * - Timeline expectations
 */
export function predictGrantOutcomes(
  snapshot: WorldModelSnapshot,
  outcomes: OutcomeObservation[] = [],
): PredictionBundle {
  const priors = getPriorsByDomain('grant_outcomes');
  const evidence = extractGrantEvidence(snapshot);
  const predictions: PredictorResult[] = [];

  // Award rate prediction
  const awardRatePrior = priors.find((p) => p.id === 'grant_award_rate_general');
  if (awardRatePrior) {
    const result = applyEvidenceToPrior(awardRatePrior, evidence, outcomes);
    predictions.push({
      id: 'grant_award_probability',
      label: 'Grant Award Probability',
      domain: 'grant_outcomes',
      prediction: result.prediction,
      sectorBaseline: { priorId: awardRatePrior.id, mean: priorMean(awardRatePrior.distribution) },
      evidenceUsed: evidence
        .filter((e) => e.priorId === awardRatePrior.id)
        .map((e) => ({ description: e.description, recencyWeight: e.recencyWeight })),
      interpretation: interpretGrantAwardRate(result.prediction),
      insight: generateGrantInsight(result.prediction, snapshot),
    });
  }

  // Amount ratio prediction
  const amountPrior = priors.find((p) => p.id === 'grant_amount_ratio');
  if (amountPrior) {
    const result = applyEvidenceToPrior(amountPrior, evidence, outcomes);
    predictions.push({
      id: 'grant_amount_ratio',
      label: 'Expected Award vs Requested',
      domain: 'grant_outcomes',
      prediction: result.prediction,
      sectorBaseline: { priorId: amountPrior.id, mean: priorMean(amountPrior.distribution) },
      evidenceUsed: evidence
        .filter((e) => e.priorId === amountPrior.id)
        .map((e) => ({ description: e.description, recencyWeight: e.recencyWeight })),
      interpretation: `When awarded, expect ~${(result.prediction.estimate * 100).toFixed(0)}% of the requested amount.`,
      insight: null,
    });
  }

  // Timeline prediction
  const timelinePrior = priors.find((p) => p.id === 'grant_timeline_months');
  if (timelinePrior) {
    const result = applyEvidenceToPrior(timelinePrior, evidence, outcomes);
    predictions.push({
      id: 'grant_decision_timeline',
      label: 'Expected Decision Timeline',
      domain: 'grant_outcomes',
      prediction: result.prediction,
      sectorBaseline: { priorId: timelinePrior.id, mean: priorMean(timelinePrior.distribution) },
      evidenceUsed: [],
      interpretation: `Typical decision timeline: ~${result.prediction.estimate.toFixed(1)} months after submission.`,
      insight: null,
    });
  }

  const dataSufficiency = assessDataSufficiency(evidence, outcomes);
  return {
    domain: 'grant_outcomes',
    predictions,
    dataSufficiency,
    summary: buildGrantSummary(predictions, dataSufficiency),
  };
}

// ─── Donor Predictor ──────────────────────────────────────────────────────

/**
 * Predict donor behavior for the org.
 * - Retention rate
 * - Recurring donor stability
 * - Gift amount trends
 */
export function predictDonorBehavior(
  snapshot: WorldModelSnapshot,
  outcomes: OutcomeObservation[] = [],
): PredictionBundle {
  const priors = getPriorsByDomain('donor_behavior');
  const evidence = extractDonorEvidence(snapshot);
  const predictions: PredictorResult[] = [];

  // Retention rate
  const retentionPrior = priors.find((p) => p.id === 'donor_retention_rate');
  if (retentionPrior) {
    const result = applyEvidenceToPrior(retentionPrior, evidence, outcomes);
    predictions.push({
      id: 'donor_retention',
      label: 'Donor Retention Rate',
      domain: 'donor_behavior',
      prediction: result.prediction,
      sectorBaseline: { priorId: retentionPrior.id, mean: priorMean(retentionPrior.distribution) },
      evidenceUsed: evidence
        .filter((e) => e.priorId === retentionPrior.id)
        .map((e) => ({ description: e.description, recencyWeight: e.recencyWeight })),
      interpretation: interpretDonorRetention(result.prediction),
      insight: generateDonorInsight(result.prediction),
    });
  }

  // Recurring donor retention
  const recurringPrior = priors.find((p) => p.id === 'recurring_donor_retention');
  if (recurringPrior) {
    const result = applyEvidenceToPrior(recurringPrior, evidence, outcomes);
    predictions.push({
      id: 'recurring_donor_retention',
      label: 'Recurring Donor Retention',
      domain: 'donor_behavior',
      prediction: result.prediction,
      sectorBaseline: { priorId: recurringPrior.id, mean: priorMean(recurringPrior.distribution) },
      evidenceUsed: evidence
        .filter((e) => e.priorId === recurringPrior.id)
        .map((e) => ({ description: e.description, recencyWeight: e.recencyWeight })),
      interpretation: `Recurring donors have a ~${(result.prediction.estimate * 100).toFixed(0)}% retention rate.`,
      insight: null,
    });
  }

  // Gift amount growth
  const growthPrior = priors.find((p) => p.id === 'donor_gift_amount_growth');
  if (growthPrior) {
    const result = applyEvidenceToPrior(growthPrior, evidence, outcomes);
    predictions.push({
      id: 'donor_gift_growth',
      label: 'Gift Amount Distribution',
      domain: 'donor_behavior',
      prediction: result.prediction,
      sectorBaseline: { priorId: growthPrior.id, mean: priorMean(growthPrior.distribution) },
      evidenceUsed: evidence
        .filter((e) => e.priorId === growthPrior.id)
        .map((e) => ({ description: e.description, recencyWeight: e.recencyWeight })),
      interpretation: `Expected typical gift: ~$${result.prediction.estimate.toFixed(0)}.`,
      insight: null,
    });
  }

  const dataSufficiency = assessDataSufficiency(evidence, outcomes);
  return {
    domain: 'donor_behavior',
    predictions,
    dataSufficiency,
    summary: buildDonorSummary(predictions, dataSufficiency),
  };
}

// ─── Campaign Predictor ───────────────────────────────────────────────────

/**
 * Predict campaign performance.
 * - Goal achievement probability
 * - Donor conversion rate
 */
export function predictCampaignPerformance(
  snapshot: WorldModelSnapshot,
  outcomes: OutcomeObservation[] = [],
): PredictionBundle {
  const priors = getPriorsByDomain('campaign_performance');
  const evidence = extractCampaignEvidence(snapshot);
  const predictions: PredictorResult[] = [];

  // Goal achievement
  const goalPrior = priors.find((p) => p.id === 'campaign_goal_achievement');
  if (goalPrior) {
    const result = applyEvidenceToPrior(goalPrior, evidence, outcomes);
    predictions.push({
      id: 'campaign_goal_probability',
      label: 'Campaign Goal Achievement',
      domain: 'campaign_performance',
      prediction: result.prediction,
      sectorBaseline: { priorId: goalPrior.id, mean: priorMean(goalPrior.distribution) },
      evidenceUsed: evidence
        .filter((e) => e.priorId === goalPrior.id)
        .map((e) => ({ description: e.description, recencyWeight: e.recencyWeight })),
      interpretation: interpretCampaignGoal(result.prediction),
      insight: generateCampaignInsight(result.prediction),
    });
  }

  // Donor conversion
  const conversionPrior = priors.find((p) => p.id === 'campaign_donor_conversion');
  if (conversionPrior) {
    const result = applyEvidenceToPrior(conversionPrior, evidence, outcomes);
    predictions.push({
      id: 'campaign_donor_conversion',
      label: 'New Donor Conversion Rate',
      domain: 'campaign_performance',
      prediction: result.prediction,
      sectorBaseline: {
        priorId: conversionPrior.id,
        mean: priorMean(conversionPrior.distribution),
      },
      evidenceUsed: evidence
        .filter((e) => e.priorId === conversionPrior.id)
        .map((e) => ({ description: e.description, recencyWeight: e.recencyWeight })),
      interpretation: `Expected new donor conversion rate: ~${(result.prediction.estimate * 100).toFixed(1)}%.`,
      insight: null,
    });
  }

  const dataSufficiency = assessDataSufficiency(evidence, outcomes);
  return {
    domain: 'campaign_performance',
    predictions,
    dataSufficiency,
    summary: buildCampaignSummary(predictions, dataSufficiency),
  };
}

// ─── Program Predictor ────────────────────────────────────────────────────

/**
 * Predict program trajectory.
 * - Continuation probability
 * - Budget growth expectations
 */
export function predictProgramTrajectory(
  snapshot: WorldModelSnapshot,
  outcomes: OutcomeObservation[] = [],
): PredictionBundle {
  const priors = getPriorsByDomain('program_trajectory');
  const evidence = extractProgramEvidence(snapshot);
  const predictions: PredictorResult[] = [];

  // Continuation rate
  const continuationPrior = priors.find((p) => p.id === 'program_continuation_rate');
  if (continuationPrior) {
    const result = applyEvidenceToPrior(continuationPrior, evidence, outcomes);
    predictions.push({
      id: 'program_continuation',
      label: 'Program Continuation Rate',
      domain: 'program_trajectory',
      prediction: result.prediction,
      sectorBaseline: {
        priorId: continuationPrior.id,
        mean: priorMean(continuationPrior.distribution),
      },
      evidenceUsed: evidence
        .filter((e) => e.priorId === continuationPrior.id)
        .map((e) => ({ description: e.description, recencyWeight: e.recencyWeight })),
      interpretation: `Active programs have a ~${(result.prediction.estimate * 100).toFixed(0)}% chance of continuing next year.`,
      insight: null,
    });
  }

  // Budget growth
  const growthPrior = priors.find((p) => p.id === 'program_growth_rate');
  if (growthPrior) {
    const result = applyEvidenceToPrior(growthPrior, evidence, outcomes);
    predictions.push({
      id: 'program_budget_growth',
      label: 'Program Budget Growth',
      domain: 'program_trajectory',
      prediction: result.prediction,
      sectorBaseline: { priorId: growthPrior.id, mean: priorMean(growthPrior.distribution) },
      evidenceUsed: [],
      interpretation: `Expected year-over-year budget growth factor: ${result.prediction.estimate.toFixed(2)}x.`,
      insight: null,
    });
  }

  const dataSufficiency = assessDataSufficiency(evidence, outcomes);
  return {
    domain: 'program_trajectory',
    predictions,
    dataSufficiency,
    summary: buildProgramSummary(predictions, dataSufficiency),
  };
}

// ─── Unified Prediction API ───────────────────────────────────────────────

/**
 * Run all predictors on a snapshot — the complete stochastic picture.
 * This is what Phil calls when building a full "outlook" for the org.
 */
export function predictAll(
  snapshot: WorldModelSnapshot,
  outcomes: OutcomeObservation[] = [],
): Map<PredictionDomain, PredictionBundle> {
  const results = new Map<PredictionDomain, PredictionBundle>();
  const forDomain = (domain: PredictionDomain): OutcomeObservation[] =>
    outcomes.filter((o) => o.domain === domain);
  results.set('grant_outcomes', predictGrantOutcomes(snapshot, forDomain('grant_outcomes')));
  results.set('donor_behavior', predictDonorBehavior(snapshot, forDomain('donor_behavior')));
  results.set(
    'campaign_performance',
    predictCampaignPerformance(snapshot, forDomain('campaign_performance')),
  );
  results.set(
    'program_trajectory',
    predictProgramTrajectory(snapshot, forDomain('program_trajectory')),
  );
  return results;
}
