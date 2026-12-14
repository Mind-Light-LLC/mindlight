import type { WorldModelSnapshot } from '../domain/snapshot.ts';
import { updatePrior, type PosteriorResult, type Prediction } from './bayesian.ts';
import type { EvidenceObservation } from './evidence.ts';
import {
  foldOutcomesIntoPosterior,
  weightedOutcomeSampleSize,
  type OutcomeObservation,
} from './outcomes.ts';
import type { DomainPrior } from './priors.ts';
import { priorConfidence, priorMean } from './priors.ts';
import type { PredictorResult } from './predictors.ts';

export function applyEvidenceToPrior(
  prior: DomainPrior,
  allEvidence: EvidenceObservation[],
  outcomeObs: OutcomeObservation[] = [],
): PosteriorResult {
  const matching = allEvidence.filter((e) => e.priorId === prior.id);
  const matchingOutcomes = outcomeObs.filter((o) => o.priorId === prior.id);

  if (matching.length === 0 && matchingOutcomes.length === 0) {
    const mean = priorMean(prior.distribution);
    return {
      posterior: { ...prior.distribution },
      prediction: {
        estimate: mean,
        lower: mean * 0.7,
        upper: Math.min(1, mean * 1.3),
        confidence: priorConfidence(prior.distribution) * 0.5,
        evidenceShift: 0,
        priorMean: mean,
        observationCount: 0,
      },
      effectiveSampleSize: 0,
    };
  }

  let currentPosterior = prior.distribution;
  let totalObservations = 0;
  for (const obs of matching) {
    const result = updatePrior(currentPosterior, obs.evidence, obs.recencyWeight);
    currentPosterior = result.posterior;
    totalObservations += result.prediction.observationCount;
  }

  const folded = foldOutcomesIntoPosterior(currentPosterior, matchingOutcomes);
  currentPosterior = folded.posterior;
  const pMean = priorMean(prior.distribution);
  const postMean = priorMean(currentPosterior);
  const seedEvidence = matching[0]?.evidence ?? matchingOutcomes[0].evidence;
  const seedResult = updatePrior(currentPosterior, seedEvidence, 0);

  return {
    posterior: currentPosterior,
    prediction: {
      ...seedResult.prediction,
      estimate: postMean,
      evidenceShift: postMean - pMean,
      priorMean: pMean,
      observationCount: totalObservations,
    },
    effectiveSampleSize: totalObservations + folded.weightedSampleSize,
  };
}

export function assessDataSufficiency(
  evidence: EvidenceObservation[],
  outcomes: OutcomeObservation[] = [],
): 'insufficient' | 'minimal' | 'moderate' | 'strong' {
  const historyObs = evidence.reduce((sum, observation) => {
    if (observation.evidence.kind === 'binomial') return sum + observation.evidence.trials;
    if (observation.evidence.kind === 'poisson') return sum + observation.evidence.count;
    if (observation.evidence.kind === 'log_scale') return sum + observation.evidence.values.length;
    return sum;
  }, 0);
  const totalObs = historyObs + weightedOutcomeSampleSize(outcomes);
  if (totalObs < 1) return 'insufficient';
  if (totalObs < 5) return 'minimal';
  if (totalObs < 20) return 'moderate';
  return 'strong';
}

export function interpretGrantAwardRate(prediction: Prediction): string {
  const pct = (prediction.estimate * 100).toFixed(0);
  if (prediction.observationCount === 0) {
    return `Sector average: ~${pct}% grant success rate. No org-specific history yet.`;
  }
  const direction =
    prediction.evidenceShift > 0.02 ? 'above' : prediction.evidenceShift < -0.02 ? 'below' : 'near';
  return `Estimated grant success rate: ~${pct}% (${direction} sector average of ${(prediction.priorMean * 100).toFixed(0)}%).`;
}

export function generateGrantInsight(
  prediction: Prediction,
  snapshot: WorldModelSnapshot,
): string | null {
  if (prediction.estimate < 0.15) {
    const pending = (snapshot.grants || []).filter(
      (grant) => grant.status === 'submitted' || grant.status === 'pending',
    );
    if (pending.length > 3) {
      return 'Consider focusing on fewer, higher-quality applications rather than volume.';
    }
  }
  if (prediction.estimate > 0.35) {
    return 'Strong track record. Consider applying to larger, more competitive grants.';
  }
  return null;
}

export function interpretDonorRetention(prediction: Prediction): string {
  const pct = (prediction.estimate * 100).toFixed(0);
  if (prediction.observationCount === 0) {
    return `Sector average donor retention: ~${pct}%. No org history to personalize yet.`;
  }
  const direction =
    prediction.evidenceShift > 0.05 ? 'above' : prediction.evidenceShift < -0.05 ? 'below' : 'near';
  return `Donor retention rate: ~${pct}% (${direction} sector average of ${(prediction.priorMean * 100).toFixed(0)}%).`;
}

export function generateDonorInsight(prediction: Prediction): string | null {
  if (prediction.estimate < 0.35) {
    return 'Retention below sector norm. Consider a thank-you sequence or impact update program.';
  }
  if (prediction.estimate > 0.6) {
    return 'Strong retention. Good candidate for a donor upgrade or major gifts program.';
  }
  return null;
}

export function interpretCampaignGoal(prediction: Prediction): string {
  const pct = (prediction.estimate * 100).toFixed(0);
  if (prediction.observationCount === 0) {
    return `Sector average campaign success: ~${pct}%. Run campaigns to build your track record.`;
  }
  return `Campaigns have a ~${pct}% chance of reaching goal (based on your history + sector).`;
}

export function generateCampaignInsight(prediction: Prediction): string | null {
  return prediction.estimate < 0.5
    ? 'Consider setting more conservative initial goals to build momentum.'
    : null;
}

export function buildGrantSummary(predictions: PredictorResult[], sufficiency: string): string {
  const award = predictions.find((prediction) => prediction.id === 'grant_award_probability');
  if (!award) return 'Grant predictions unavailable.';
  const pct = (award.prediction.estimate * 100).toFixed(0);
  const qualifier = sufficiency === 'insufficient' ? ' (sector baseline, no org history)' : '';
  return `Grant outlook: ~${pct}% expected success rate${qualifier}.`;
}

export function buildDonorSummary(predictions: PredictorResult[], sufficiency: string): string {
  const retention = predictions.find((prediction) => prediction.id === 'donor_retention');
  if (!retention) return 'Donor predictions unavailable.';
  const pct = (retention.prediction.estimate * 100).toFixed(0);
  const qualifier = sufficiency === 'insufficient' ? ' (sector baseline)' : '';
  return `Donor outlook: ~${pct}% expected retention${qualifier}.`;
}

export function buildCampaignSummary(predictions: PredictorResult[], sufficiency: string): string {
  const goal = predictions.find((prediction) => prediction.id === 'campaign_goal_probability');
  if (!goal) return 'Campaign predictions unavailable.';
  const pct = (goal.prediction.estimate * 100).toFixed(0);
  const qualifier = sufficiency === 'insufficient' ? ' (sector baseline)' : '';
  return `Campaign outlook: ~${pct}% chance of hitting goal${qualifier}.`;
}

export function buildProgramSummary(predictions: PredictorResult[], sufficiency: string): string {
  const continuation = predictions.find((prediction) => prediction.id === 'program_continuation');
  if (!continuation) return 'Program predictions unavailable.';
  const pct = (continuation.prediction.estimate * 100).toFixed(0);
  const qualifier = sufficiency === 'insufficient' ? ' (sector baseline)' : '';
  return `Program outlook: ~${pct}% continuation rate${qualifier}.`;
}
