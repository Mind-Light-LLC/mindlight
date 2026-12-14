/**
 * Outcome adapter -- maps realized, verification-weighted feedback rows into
 * the dynamics observation type so the online posterior can validate against
 * reality, not just history.
 *
 * Wave 1a of the continual learning loop (docs/engineering/
 * PHIL_CONTINUAL_LOOP_BUILD_PLAN.md). Depends on Wave 0: the
 * `phil_prediction_feedback` row shape and the verification weight table live
 * in `_shared/philOutcome/` (same Deno runtime, allowed import). DUPLICATION IS
 * NOT introduced here: this module reuses the Wave 0 types and weight table
 * directly. There is NO cross-runtime import (`src/` <-> `supabase/functions/`).
 *
 * Two principles carried over from the grader:
 *   1. Verification-weighted. The observation's `weight` is the row's
 *      `learning_weight` (clamped), or the level-table weight as a safe
 *      fallback. L0 stays near 0; L4 is 1.0. Never weight L0 at full strength.
 *   2. Never invent a number. A categorical outcome, or a numeric outcome whose
 *      `actual_value` is missing / non-finite / out of range, maps to `null`.
 *      The dynamics are numeric; we do not fabricate a value the outcome did
 *      not supply.
 *
 * No `any`. Pure (no I/O). Never throws.
 */

import type { Evidence } from './evidence.ts';
import type { PredictionDomain, PriorDistribution } from './priors.ts';
import { updatePriorWithOutcome, evidenceTrialCount } from './bayesian.ts';
import { LEARNING_WEIGHT_BY_LEVEL, learningWeightForLevel } from '../../philOutcome/mod.ts';
import type {
  Divergence,
  PhilPredictionFeedback,
  VerificationLevel,
} from '../../philOutcome/mod.ts';

export { LEARNING_WEIGHT_BY_LEVEL };

/**
 * Pseudo-trial budget for a single realized rate outcome. A realized rate is
 * one well-attested data point, not a fabricated sample of 100. At budget 1 a
 * full-weight (L4) rate outcome contributes a single binomial trial to the
 * posterior, so it nudges rather than swamps the prior; an L0 rate outcome
 * contributes ~0.05 of a trial. Keep this small and explicit on purpose.
 */
export const OUTCOME_RATE_PSEUDO_TRIALS = 1;

/**
 * A realized-outcome observation ready to fold into the posterior. Carries the
 * verification-derived `weight` (the loop's whole point) and the mapped
 * `evidence`. `priorId` + `domain` say which prediction this outcome validates;
 * the feedback row does not carry them, so the caller supplies them explicitly
 * (no guessing).
 */
export type OutcomeObservation = {
  /** Which prior this realized outcome updates. */
  priorId: string;
  /** The prediction domain. */
  domain: PredictionDomain;
  /** The realized evidence, mapped from the outcome's actual value. */
  evidence: Evidence;
  /** Verification-derived learning weight in [0,1]. L0 near 0; L4 = 1.0. */
  weight: number;
  /** Optional recency weight in [0,1]; the predictor defaults it to 1.0. */
  recencyWeight?: number;
  /** The verification level this weight came from (for audit / display). */
  verificationLevel: VerificationLevel;
  /** Human-readable description of what was observed. */
  description: string;
};

/** Options the caller must supply: which prediction the outcome validates. */
export type OutcomeMappingOptions = {
  /** The prior id this realized outcome should update (e.g. 'donor_retention_rate'). */
  priorId: string;
  /** The prediction domain of that prior. */
  domain: PredictionDomain;
  /** Optional recency weight in [0,1] for this outcome. */
  recencyWeight?: number;
};

/** A finite number narrowed from unknown. NaN / Infinity do not count. */
function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

/** Clamp into [0,1]; non-finite -> null (caller decides the fallback). */
function asUnitInterval(value: unknown): number | null {
  const n = asFiniteNumber(value);
  if (n === null) return null;
  if (n < 0 || n > 1) return null;
  return n;
}

/**
 * Resolve the verification-derived weight for a row. The row's own
 * `learning_weight` is the source of truth when it is a usable [0,1] number;
 * otherwise fall back to the level table via `learningWeightForLevel` (which
 * itself fails safe to the L0 weight for unknown levels). Never invents a
 * weight; never returns full strength for L0.
 */
function resolveWeight(row: PhilPredictionFeedback): number {
  const fromRow = asUnitInterval(row.learning_weight);
  if (fromRow !== null) return fromRow;
  return learningWeightForLevel(row.verification_level);
}

/**
 * Map the realized `actual_value` to conjugate `Evidence`, gated by the
 * divergence kind. Returns `null` for categorical outcomes and for any numeric
 * outcome whose value is missing / non-finite / out of range. Never fabricates.
 */
function actualToEvidence(actual: unknown, divergence: Divergence): Evidence | null {
  switch (divergence.kind) {
    case 'rate': {
      const rate = asUnitInterval(actual);
      if (rate === null) return null;
      const trials = OUTCOME_RATE_PSEUDO_TRIALS;
      return {
        kind: 'binomial',
        successes: Math.round(rate * trials),
        trials,
      };
    }
    case 'count': {
      const count = asFiniteNumber(actual);
      if (count === null || count < 0) return null;
      return { kind: 'poisson', count, duration: 1 };
    }
    case 'amount': {
      const amount = asFiniteNumber(actual);
      if (amount === null || amount <= 0) return null;
      return { kind: 'log_scale', values: [amount] };
    }
    case 'categorical':
      // A category is not a conjugate numeric update. Do not fold it in.
      return null;
  }
}

/**
 * Map a single `phil_prediction_feedback` row to an `OutcomeObservation`, or
 * `null` when the realized value cannot be folded into a numeric posterior
 * update (categorical, or non-finite / out-of-range numeric). The caller
 * supplies `priorId` + `domain` (the row does not carry them).
 */
export function outcomeFeedbackToObservation(
  row: PhilPredictionFeedback,
  opts: OutcomeMappingOptions,
): OutcomeObservation | null {
  const evidence = actualToEvidence(row.actual_value, row.divergence);
  if (evidence === null) return null;

  const weight = resolveWeight(row);
  const description = describeOutcome(row, opts.priorId);

  return {
    priorId: opts.priorId,
    domain: opts.domain,
    evidence,
    weight,
    recencyWeight: opts.recencyWeight,
    verificationLevel: row.verification_level,
    description,
  };
}

/**
 * Map an array of feedback rows, dropping the rows whose realized value cannot
 * be folded (categorical / non-numeric). All rows share the same prior mapping;
 * callers with mixed priors should call the single-row form per prior.
 */
export function outcomeFeedbackToObservations(
  rows: readonly PhilPredictionFeedback[],
  opts: OutcomeMappingOptions,
): OutcomeObservation[] {
  const out: OutcomeObservation[] = [];
  for (const row of rows) {
    const obs = outcomeFeedbackToObservation(row, opts);
    if (obs !== null) out.push(obs);
  }
  return out;
}

/** Build a short, honest description of a realized outcome for display. */
function describeOutcome(row: PhilPredictionFeedback, priorId: string): string {
  const level = row.verification_level;
  const kind = row.divergence.kind;
  return `Realized ${kind} outcome for ${priorId} (verification ${level})`;
}

/** Clamp a number into [0,1]; non-finite -> 0 (the safe floor). */
function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * The effective (verification x recency) weight an outcome contributes. The two
 * axes compose multiplicatively so an old, low-verification outcome is doubly
 * discounted. L0 stays near 0; this is never full strength for an L0 outcome.
 */
export function effectiveOutcomeWeight(obs: OutcomeObservation): number {
  const recency = obs.recencyWeight === undefined ? 1 : clamp01(obs.recencyWeight);
  return clamp01(obs.weight) * recency;
}

/**
 * The total WEIGHTED sample-size credit a set of outcomes contributes: the sum
 * of each outcome's `effectiveWeight * impliedTrialCount`. This is the
 * warm-start gate's currency. A flood of self-attested (L0) outcomes adds only
 * its tiny share, so it cannot fake a warm start.
 */
export function weightedOutcomeSampleSize(outcomes: readonly OutcomeObservation[]): number {
  return outcomes.reduce(
    (sum, obs) => sum + effectiveOutcomeWeight(obs) * evidenceTrialCount(obs.evidence),
    0,
  );
}

/**
 * Fold a list of realized, verification-weighted outcomes into a starting
 * posterior. Returns the updated distribution and the weighted sample-size
 * credit (see `weightedOutcomeSampleSize`).
 *
 * Pure; order does not matter for conjugate updates.
 */
export function foldOutcomesIntoPosterior(
  start: PriorDistribution,
  outcomes: readonly OutcomeObservation[],
): { posterior: PriorDistribution; weightedSampleSize: number } {
  let posterior = start;
  for (const obs of outcomes) {
    posterior = updatePriorWithOutcome(posterior, obs).posterior;
  }
  return { posterior, weightedSampleSize: weightedOutcomeSampleSize(outcomes) };
}
