/**
 * Predicted-vs-actual grader (Edge / Deno runtime).
 *
 * Wave 0, Piece 3. Pure (no I/O). Given a stored prediction and a realized
 * actual, computes a typed `Divergence` and the verification-weighted
 * `learning_weight`, then assembles the `phil_prediction_feedback` row for the
 * recorder to write.
 *
 * Two non-negotiable principles:
 *   1. Verification-weighted learning. `learning_weight` is a monotonic
 *      function of the verification level. L0 (self-attested) is near-zero so
 *      the loop never compounds noise from self-attestation; L2 (cross-source)
 *      is the trusted floor; L3 / L4 are higher but never assumed causal.
 *   2. Never invent a number. The grader only does arithmetic on numbers the
 *      prediction / actual actually supplied. A missing or non-numeric input
 *      for a numeric kind yields a zero-magnitude divergence with a note, not a
 *      fabricated figure.
 *
 * DUPLICATION NOTE: the weight table and the divergence math are Edge-only
 * runtime logic. The src mirror (`src/types/philOutcome.ts`) carries the type
 * shapes; it does not re-implement this grader (the grader runs server-side
 * only, inside the recorder). Keep the weight semantics in sync with the
 * migration comment on `phil_prediction_feedback.learning_weight`.
 */

import type {
  Divergence,
  DivergenceKind,
  PhilActionOutcomeEvent,
  PhilPredictionFeedback,
  VerificationLevel,
} from './types.ts';

/**
 * Verification-weighted learning weights, low to high. Strictly monotonic.
 *
 *   L0 -> 0.05  self-attested: near-zero. The loop must not compound noise
 *               from a self-claim. Non-zero so an L0 outcome is still recorded
 *               with a faint signal, never silently dropped.
 *   L1 -> 0.30  document-backed (a verbatim source span).
 *   L2 -> 0.60  cross-source corroborated: the trusted floor for learning.
 *   L3 -> 0.85  third-party / official record (IRS, Candid, controlled capture).
 *   L4 -> 1.00  independent evaluation. Highest, but the caller must still not
 *               read this as proof of causation.
 *
 * Frozen so the mapping is one auditable place.
 */
export const LEARNING_WEIGHT_BY_LEVEL: Readonly<Record<VerificationLevel, number>> = Object.freeze({
  L0: 0.05,
  L1: 0.3,
  L2: 0.6,
  L3: 0.85,
  L4: 1.0,
});

/**
 * Weight for a verification level. Unknown / garbage levels (arriving through
 * an untyped JSONB boundary) fail safe to the L0 weight (the weakest signal),
 * never the strongest.
 */
export function learningWeightForLevel(level: VerificationLevel | string): number {
  return LEARNING_WEIGHT_BY_LEVEL[level as VerificationLevel] ?? LEARNING_WEIGHT_BY_LEVEL.L0;
}

/** A finite number, narrowed from unknown. NaN and Infinity do not count. */
function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

/**
 * Numeric divergence shared by `count`, `amount`, and `rate`. Returns a
 * zero-magnitude divergence with a note when either side is not a finite
 * number (never fabricates a figure). `normalized_error` is defined only when
 * `predicted` is a non-zero finite number.
 */
function numericDivergence(predicted: unknown, actual: unknown, kind: DivergenceKind): Divergence {
  const p = asFiniteNumber(predicted);
  const a = asFiniteNumber(actual);

  if (p === null || a === null) {
    return {
      kind,
      magnitude: 0,
      signed_error: 0,
      note: 'insufficient inputs: predicted and actual must both be finite numbers; no value invented',
    };
  }

  const signed = a - p;
  const divergence: Divergence = {
    kind,
    magnitude: Math.abs(signed),
    signed_error: signed,
  };
  if (p !== 0) {
    divergence.normalized_error = signed / Math.abs(p);
  }
  return divergence;
}

/**
 * Categorical divergence. Equality only: magnitude 1 on mismatch, 0 on match.
 * No sign on a category (signed_error is 0). Missing inputs are treated as a
 * mismatch only when exactly one side is missing; both missing is a match-by-
 * absence with a note (no fabricated category).
 */
function categoricalDivergence(predicted: unknown, actual: unknown): Divergence {
  const pMissing = predicted === undefined || predicted === null;
  const aMissing = actual === undefined || actual === null;

  if (pMissing && aMissing) {
    return {
      kind: 'categorical',
      magnitude: 0,
      signed_error: 0,
      note: 'both predicted and actual absent; treated as no divergence',
    };
  }

  const equal = predicted === actual;
  return {
    kind: 'categorical',
    magnitude: equal ? 0 : 1,
    signed_error: 0,
    note: equal ? 'categorical match' : 'categorical mismatch',
  };
}

/**
 * Compute the typed divergence between a prediction and a realized actual for
 * the given kind. Pure; never throws; never invents a number.
 */
export function computeDivergence(
  predicted: unknown,
  actual: unknown,
  kind: DivergenceKind,
): Divergence {
  switch (kind) {
    case 'count':
    case 'amount':
    case 'rate':
      return numericDivergence(predicted, actual, kind);
    case 'categorical':
      return categoricalDivergence(predicted, actual);
  }
}

/**
 * Assemble a `phil_prediction_feedback` row (minus the db-assigned id and
 * created_at) from an outcome event plus the predicted / actual values and the
 * divergence kind. Combines `computeDivergence` with the verification-weighted
 * `learningWeightForLevel`. The grader does no I/O: the recorder writes the
 * returned row.
 *
 * `outcome.id` must be set (the outcome row was inserted first). Throws only on
 * the programmer error of a missing outcome id; never on data shape.
 */
export function buildFeedbackRow(args: {
  outcome: PhilActionOutcomeEvent & { id: string };
  predictedValue: unknown;
  actualValue: unknown;
  kind: DivergenceKind;
}): PhilPredictionFeedback {
  const { outcome, predictedValue, actualValue, kind } = args;
  if (!outcome.id) {
    throw new Error('buildFeedbackRow requires an inserted outcome with an id');
  }
  const divergence = computeDivergence(predictedValue, actualValue, kind);
  return {
    outcome_id: outcome.id,
    nonprofit_id: outcome.nonprofit_id,
    run_id: outcome.run_id,
    predicted_value: predictedValue ?? null,
    actual_value: actualValue ?? null,
    divergence,
    verification_level: outcome.verification_level,
    learning_weight: learningWeightForLevel(outcome.verification_level),
  };
}

/**
 * Best-effort inference of the divergence kind from the actual payload shape
 * when the caller did not specify one. A finite number -> 'amount' (the most
 * general numeric kind); anything else -> 'categorical'. The caller may always
 * override; this only spares simple callers from passing a kind.
 */
export function inferDivergenceKind(actual: unknown): DivergenceKind {
  return asFiniteNumber(actual) !== null ? 'amount' : 'categorical';
}
