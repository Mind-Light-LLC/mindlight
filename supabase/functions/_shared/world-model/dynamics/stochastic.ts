/**
 * Stochastic simulation — extends Phase 4's deterministic transition with
 * probabilistic outcomes from the learned dynamics layer.
 *
 * Phase 4's `simulate()` answers: "If we apply these exact effects, what
 * does the snapshot look like?" — deterministic, no uncertainty.
 *
 * Phase 5's `simulateStochastic()` answers: "If we take this action, what
 * are the probable outcomes given sector priors + our history?" — includes
 * uncertainty ranges and likelihood estimates.
 *
 * Example:
 *   Deterministic: "Submit grant application" → application moves to 'submitted' status
 *   Stochastic: "Submit grant application" → 20% chance of award (range: 15-28%),
 *               expected ~3 months to decision, if awarded likely ~85% of requested amount
 *
 * The stochastic layer ADDS predictions to the deterministic result. It does
 * not replace it — the exact effects still apply, and then probabilistic
 * annotations are layered on top describing what might happen next.
 */

import type { WorldModelSnapshot } from '../domain/snapshot.ts';
import type { ActionDescriptor } from '../state/effects.ts';
import type { SimulationResult } from '../state/transition.ts';
import { simulate } from '../state/simulate.ts';
import type { PredictionDomain } from './priors.ts';
import type { PredictionBundle, PredictorResult } from './predictors.ts';
import {
  predictGrantOutcomes,
  predictDonorBehavior,
  predictCampaignPerformance,
  predictProgramTrajectory,
} from './predictors.ts';

// ─── Stochastic Result Types ──────────────────────────────────────────────

/**
 * A probabilistic outcome — what MIGHT happen after the deterministic effects.
 */
export type ProbabilisticOutcome = {
  /** What this outcome describes. */
  label: string;
  /** Probability this outcome occurs (0-1). */
  probability: number;
  /** Confidence in the probability estimate (0-1). */
  confidence: number;
  /** Lower bound (80% credible interval). */
  lower: number;
  /** Upper bound (80% credible interval). */
  upper: number;
  /** Which domain this prediction belongs to. */
  domain: PredictionDomain;
  /** Time horizon for this prediction (months). */
  timeHorizonMonths: number | null;
  /** Human-readable explanation. */
  explanation: string;
};

/**
 * A scenario — one possible future state with its likelihood.
 * Multiple scenarios form a "fan" of possible futures.
 */
export type Scenario = {
  /** Name of this scenario (e.g., "optimistic", "likely", "pessimistic"). */
  name: string;
  /** Overall probability of this scenario manifesting. */
  probability: number;
  /** Key outcomes in this scenario. */
  outcomes: ProbabilisticOutcome[];
  /** Impact on key metrics if this scenario occurs. */
  metricImpacts: MetricImpact[];
};

/**
 * How a metric changes under a scenario.
 */
export type MetricImpact = {
  metric: string;
  currentValue: number | null;
  projectedValue: number;
  unit: string;
};

/**
 * The complete stochastic simulation result.
 * Extends the deterministic SimulationResult with probabilistic layers.
 */
export type StochasticSimulationResult = {
  /** The deterministic result (Phase 4 — what definitely changes). */
  deterministic: SimulationResult;
  /** Probabilistic outcomes relevant to this action. */
  outcomes: ProbabilisticOutcome[];
  /** Scenario fan (likely, optimistic, pessimistic). */
  scenarios: Scenario[];
  /** Overall risk assessment. */
  riskLevel: 'low' | 'moderate' | 'high';
  /** Risk factors identified. */
  riskFactors: string[];
  /** Human-readable narrative combining deterministic + stochastic. */
  narrative: string;
  /** Data sufficiency warning (if predictions are sector-only). */
  dataWarning: string | null;
};

// ─── Stochastic Simulation ────────────────────────────────────────────────

/**
 * Simulate an action with both deterministic effects AND probabilistic outcomes.
 *
 * Flow:
 *   1. Apply deterministic effects (Phase 4 simulate())
 *   2. Identify which prediction domains are affected by this action
 *   3. Run the relevant predictors on the resulting snapshot
 *   4. Build probabilistic outcomes and scenarios
 *   5. Compose into a unified narrative
 */
export function simulateStochastic(
  original: WorldModelSnapshot,
  action: ActionDescriptor,
): StochasticSimulationResult {
  // Step 1: Deterministic simulation
  const deterministic = simulate(original, action);

  // Step 2: Identify affected domains
  const affectedDomains = identifyAffectedDomains(action);

  // Step 3: Run predictions on the post-action snapshot
  const predictions = runRelevantPredictors(deterministic.snapshot, affectedDomains);

  // Step 4: Build outcomes and scenarios
  const outcomes = buildOutcomes(predictions, action);
  const scenarios = buildScenarios(outcomes, predictions);

  // Step 5: Risk assessment
  const { riskLevel, riskFactors } = assessRisk(deterministic, predictions);

  // Step 6: Data sufficiency check
  const dataWarning = buildDataWarning(predictions);

  // Step 7: Compose narrative
  const narrative = buildNarrative(deterministic, outcomes, scenarios, riskLevel);

  return {
    deterministic,
    outcomes,
    scenarios,
    riskLevel,
    riskFactors,
    narrative,
    dataWarning,
  };
}

/**
 * Get a full stochastic outlook for the org without any action.
 * "Where are we headed based on current trajectory?"
 */
export function getStochasticOutlook(snapshot: WorldModelSnapshot): {
  predictions: Map<PredictionDomain, PredictionBundle>;
  overallHealth: 'strong' | 'moderate' | 'at_risk';
  narrative: string;
} {
  const predictions = new Map<PredictionDomain, PredictionBundle>();
  predictions.set('grant_outcomes', predictGrantOutcomes(snapshot));
  predictions.set('donor_behavior', predictDonorBehavior(snapshot));
  predictions.set('campaign_performance', predictCampaignPerformance(snapshot));
  predictions.set('program_trajectory', predictProgramTrajectory(snapshot));

  const overallHealth = assessOverallHealth(predictions);
  const narrative = buildOutlookNarrative(predictions, overallHealth);

  return { predictions, overallHealth, narrative };
}

// ─── Internal Helpers ─────────────────────────────────────────────────────

/** Determine which prediction domains an action affects. */
function identifyAffectedDomains(action: ActionDescriptor): PredictionDomain[] {
  const domains = new Set<PredictionDomain>();

  for (const effect of action.effects) {
    if (
      effect.kind === 'add_entity' ||
      effect.kind === 'remove_entity' ||
      effect.kind === 'update_entity'
    ) {
      const collection = effect.collection;
      if (collection === 'grants' || collection === 'grantApplications') {
        domains.add('grant_outcomes');
      }
      if (collection === 'donations') {
        domains.add('donor_behavior');
      }
      if (collection === 'campaigns') {
        domains.add('campaign_performance');
      }
      if (collection === 'programs') {
        domains.add('program_trajectory');
      }
    }
    if (effect.kind === 'update_scalar') {
      // Org-level changes might affect financial health
      domains.add('financial_health');
    }
  }

  // Always include the most relevant domain if none detected
  if (domains.size === 0) {
    domains.add('program_trajectory');
  }

  return [...domains];
}

/** Run predictors only for affected domains. */
function runRelevantPredictors(
  snapshot: WorldModelSnapshot,
  domains: PredictionDomain[],
): Map<PredictionDomain, PredictionBundle> {
  const results = new Map<PredictionDomain, PredictionBundle>();

  for (const domain of domains) {
    switch (domain) {
      case 'grant_outcomes':
        results.set(domain, predictGrantOutcomes(snapshot));
        break;
      case 'donor_behavior':
        results.set(domain, predictDonorBehavior(snapshot));
        break;
      case 'campaign_performance':
        results.set(domain, predictCampaignPerformance(snapshot));
        break;
      case 'program_trajectory':
        results.set(domain, predictProgramTrajectory(snapshot));
        break;
      case 'financial_health':
        // Financial health uses program + grant data
        results.set(domain, predictProgramTrajectory(snapshot));
        break;
    }
  }

  return results;
}

/** Convert prediction bundles into probabilistic outcomes. */
function buildOutcomes(
  predictions: Map<PredictionDomain, PredictionBundle>,
  _action: ActionDescriptor,
): ProbabilisticOutcome[] {
  const outcomes: ProbabilisticOutcome[] = [];

  for (const [domain, bundle] of predictions) {
    for (const pred of bundle.predictions) {
      outcomes.push({
        label: pred.label,
        probability: pred.prediction.estimate,
        confidence: pred.prediction.confidence,
        lower: pred.prediction.lower,
        upper: pred.prediction.upper,
        domain,
        timeHorizonMonths: inferTimeHorizon(pred),
        explanation: pred.interpretation,
      });
    }
  }

  return outcomes;
}

/** Build likely/optimistic/pessimistic scenarios from outcomes. */
function buildScenarios(
  outcomes: ProbabilisticOutcome[],
  predictions: Map<PredictionDomain, PredictionBundle>,
): Scenario[] {
  if (outcomes.length === 0) return [];

  const metricImpacts = buildMetricImpactsFromPredictions(predictions);

  return [
    {
      name: 'likely',
      probability: 0.6,
      outcomes: outcomes.map((o) => ({ ...o })),
      metricImpacts: metricImpacts.likely,
    },
    {
      name: 'optimistic',
      probability: 0.2,
      outcomes: outcomes.map((o) => ({
        ...o,
        probability: Math.min(1, o.upper),
        explanation: `Optimistic: ${o.label} at upper bound`,
      })),
      metricImpacts: metricImpacts.optimistic,
    },
    {
      name: 'pessimistic',
      probability: 0.2,
      outcomes: outcomes.map((o) => ({
        ...o,
        probability: o.lower,
        explanation: `Pessimistic: ${o.label} at lower bound`,
      })),
      metricImpacts: metricImpacts.pessimistic,
    },
  ];
}

/** Assess risk from the simulation. */
function assessRisk(
  deterministic: SimulationResult,
  predictions: Map<PredictionDomain, PredictionBundle>,
): { riskLevel: 'low' | 'moderate' | 'high'; riskFactors: string[] } {
  const factors: string[] = [];

  // Check if deterministic effects had errors
  if (!deterministic.ok) {
    factors.push('Some effects could not be applied');
  }

  // Check data sufficiency
  for (const [, bundle] of predictions) {
    if (bundle.dataSufficiency === 'insufficient') {
      factors.push(
        `Predictions based on sector averages only (no org history for ${bundle.domain})`,
      );
    }
  }

  // Check for low-confidence high-stakes predictions
  for (const [, bundle] of predictions) {
    for (const pred of bundle.predictions) {
      if (pred.prediction.confidence < 0.3 && pred.domain === 'grant_outcomes') {
        factors.push('Grant predictions have low confidence — limited history');
      }
    }
  }

  const riskLevel = factors.length === 0 ? 'low' : factors.length <= 2 ? 'moderate' : 'high';
  return { riskLevel, riskFactors: factors };
}

/** Build data sufficiency warning. */
function buildDataWarning(predictions: Map<PredictionDomain, PredictionBundle>): string | null {
  const insufficient = [...predictions.values()].filter(
    (b) => b.dataSufficiency === 'insufficient',
  );
  if (insufficient.length === 0) return null;
  const domains = insufficient.map((b) => b.domain.replace(/_/g, ' ')).join(', ');
  return `Limited org history for: ${domains}. Predictions use sector averages until more data accumulates.`;
}

/** Compose narrative from all layers. */
function buildNarrative(
  deterministic: SimulationResult,
  outcomes: ProbabilisticOutcome[],
  scenarios: Scenario[],
  riskLevel: string,
): string {
  const parts: string[] = [];

  // Deterministic layer
  if (deterministic.ok) {
    parts.push('**Immediate effect:** Action applies cleanly.');
  } else {
    parts.push(`**Immediate effect:** ${deterministic.errors.length} issue(s) applying effects.`);
  }

  // Stochastic layer
  if (outcomes.length > 0) {
    const topOutcome = outcomes[0];
    parts.push(`**Outlook:** ${topOutcome.explanation}`);
  }

  // Scenarios
  const likely = scenarios.find((s) => s.name === 'likely');
  if (likely && likely.outcomes.length > 0) {
    const mainProb = likely.outcomes[0];
    parts.push(
      `**Most likely scenario (${(likely.probability * 100).toFixed(0)}%):** ${mainProb.label} at ~${(mainProb.probability * 100).toFixed(0)}%.`,
    );
  }

  // Risk
  if (riskLevel !== 'low') {
    parts.push(`**Risk level:** ${riskLevel}.`);
  }

  return parts.join(' ');
}

/** Infer time horizon for a prediction. */
function inferTimeHorizon(pred: PredictorResult): number | null {
  if (pred.id.includes('timeline')) return pred.prediction.estimate;
  if (pred.id.includes('retention')) return 12;
  if (pred.id.includes('continuation')) return 12;
  if (pred.id.includes('campaign')) return 3;
  if (pred.id.includes('grant_award')) return 6;
  return null;
}

/** Build metric impacts for each scenario tier. */
function buildMetricImpactsFromPredictions(predictions: Map<PredictionDomain, PredictionBundle>): {
  likely: MetricImpact[];
  optimistic: MetricImpact[];
  pessimistic: MetricImpact[];
} {
  const likely: MetricImpact[] = [];
  const optimistic: MetricImpact[] = [];
  const pessimistic: MetricImpact[] = [];

  for (const [, bundle] of predictions) {
    for (const pred of bundle.predictions) {
      const metric = pred.label;
      likely.push({
        metric,
        currentValue: pred.prediction.priorMean,
        projectedValue: pred.prediction.estimate,
        unit: pred.domain.includes('rate') || pred.id.includes('rate') ? '%' : '',
      });
      optimistic.push({
        metric,
        currentValue: pred.prediction.priorMean,
        projectedValue: pred.prediction.upper,
        unit: pred.domain.includes('rate') || pred.id.includes('rate') ? '%' : '',
      });
      pessimistic.push({
        metric,
        currentValue: pred.prediction.priorMean,
        projectedValue: pred.prediction.lower,
        unit: pred.domain.includes('rate') || pred.id.includes('rate') ? '%' : '',
      });
    }
  }

  return { likely, optimistic, pessimistic };
}

/** Assess overall organizational health from predictions. */
function assessOverallHealth(
  predictions: Map<PredictionDomain, PredictionBundle>,
): 'strong' | 'moderate' | 'at_risk' {
  let strongCount = 0;
  let weakCount = 0;

  for (const [, bundle] of predictions) {
    for (const pred of bundle.predictions) {
      if (pred.prediction.estimate > pred.prediction.priorMean * 1.1) {
        strongCount++;
      } else if (pred.prediction.estimate < pred.prediction.priorMean * 0.8) {
        weakCount++;
      }
    }
  }

  if (weakCount >= 3) return 'at_risk';
  if (strongCount >= 3) return 'strong';
  return 'moderate';
}

/** Build outlook narrative. */
function buildOutlookNarrative(
  predictions: Map<PredictionDomain, PredictionBundle>,
  health: string,
): string {
  const summaries = [...predictions.values()].map((b) => b.summary);
  const healthText =
    health === 'strong'
      ? 'Overall trajectory is strong — outperforming sector averages.'
      : health === 'at_risk'
        ? 'Some areas need attention — performing below sector benchmarks.'
        : 'Overall trajectory is moderate — performing near sector averages.';

  return `${healthText}\n\n${summaries.join('\n')}`;
}
