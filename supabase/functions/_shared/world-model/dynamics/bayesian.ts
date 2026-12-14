/**
 * Bayesian updating engine — the core of domain meta-learning.
 *
 * This implements the "adaptation" mechanism: given a sector-wide prior
 * and org-specific evidence, produce a posterior distribution that
 * represents the updated belief about this specific nonprofit.
 *
 * The conjugate prior approach ensures updates are:
 * - Analytically tractable (no MCMC sampling needed)
 * - Interpretable (the posterior has a clear "effective sample size")
 * - Incremental (new evidence can be incorporated without reprocessing)
 *
 * This is the WorMI paper's "compound attention" in statistical form:
 * instead of neural attention weights blending world models, we use
 * Bayesian updating to blend sector priors with org-specific observations.
 */

import type { BetaPrior, GammaPrior, LogNormalPrior, PriorDistribution } from './priors.ts';
import { priorMean, priorVariance, priorConfidence } from './priors.ts';
import type { Evidence } from './evidence.ts';

// ─── Posterior Types ──────────────────────────────────────────────────────

/**
 * A prediction with confidence bounds.
 * This is what Phil shows the user: a point estimate plus uncertainty.
 */
export type Prediction = {
  /** Point estimate (posterior mean). */
  estimate: number;
  /** Lower bound of credible interval (default 80%). */
  lower: number;
  /** Upper bound of credible interval (default 80%). */
  upper: number;
  /** Confidence level (0-1) based on posterior precision. */
  confidence: number;
  /** How much the org's data shifted the prediction from the sector base rate. */
  evidenceShift: number;
  /** The prior used (sector base rate). */
  priorMean: number;
  /** Number of org-specific observations incorporated. */
  observationCount: number;
};

/**
 * The full posterior result including the updated distribution.
 */
export type PosteriorResult = {
  /** The updated distribution after incorporating evidence. */
  posterior: PriorDistribution;
  /** The prediction derived from the posterior. */
  prediction: Prediction;
  /** Effective sample size (how much data supports this). */
  effectiveSampleSize: number;
};

// ─── Bayesian Update Functions ────────────────────────────────────────────

/**
 * Update a prior distribution with observed evidence.
 *
 * This is the core meta-learning operation:
 *   posterior = prior × likelihood(evidence)
 *
 * Each (prior type, evidence type) pair has an analytically-derived
 * conjugate update rule.
 *
 * @param prior - The sector-wide base rate
 * @param evidence - Org-specific observations
 * @param recencyWeight - How much to weight this evidence (0-1, decays with age)
 */
export function updatePrior(
  prior: PriorDistribution,
  evidence: Evidence,
  recencyWeight: number = 1.0,
): PosteriorResult {
  const weight = clamp01(recencyWeight);

  switch (prior.kind) {
    case 'beta':
      return updateBeta(prior, evidence, weight);
    case 'gamma':
      return updateGamma(prior, evidence, weight);
    case 'log_normal':
      return updateLogNormal(prior, evidence, weight);
  }
}

/**
 * A realized-outcome observation, structurally. This is the verification-
 * weighted learning signal that closes the loop into the posterior: the
 * dynamics learn from whether Phil was actually right, not just from history.
 *
 * `weight` is the verification-derived learning weight in [0,1] (L0 -> 0.05,
 * L4 -> 1.00; see _shared/philOutcome/grader.ts LEARNING_WEIGHT_BY_LEVEL). It
 * is a DISTINCT axis from `recencyWeight` (how old the evidence is). The two
 * compose multiplicatively so an old, low-verification outcome is doubly
 * discounted and a fresh, independently evaluated outcome is full strength.
 */
export type WeightedOutcomeUpdate = {
  /** The realized evidence (already mapped from the actual outcome value). */
  evidence: Evidence;
  /** Verification-derived learning weight in [0,1]. Never above 1; L0 stays near 0. */
  weight: number;
  /** Optional recency weight in [0,1]. Defaults to 1.0 (treat as current). */
  recencyWeight?: number;
};

/**
 * Update a prior from a realized, verification-weighted outcome.
 *
 * This is the named, auditable entrypoint for the continual-learning loop. It
 * composes the verification weight with the recency weight and delegates to the
 * single conjugate engine in `updatePrior` (no duplicate Beta / Gamma /
 * LogNormal math). An L0 outcome (weight 0.05) barely moves the posterior; an
 * L4 outcome (weight 1.0) moves it like a full observation. The weighting is
 * what stops the loop from compounding noise from self-attestation.
 *
 * @param prior - The current belief (sector prior or an already-updated posterior).
 * @param obs - The realized outcome with its verification weight.
 */
export function updatePriorWithOutcome(
  prior: PriorDistribution,
  obs: WeightedOutcomeUpdate,
): PosteriorResult {
  const recency = obs.recencyWeight === undefined ? 1.0 : clamp01(obs.recencyWeight);
  const effectiveWeight = clamp01(obs.weight) * recency;
  return updatePrior(prior, obs.evidence, effectiveWeight);
}

/**
 * The raw trial / sample count an evidence item implies, before any weighting.
 * Used by the predictor to credit a weighted realized outcome to the effective
 * sample size by exactly `effectiveWeight * impliedTrialCount`, so a low-weight
 * outcome raises the effective sample size only by its small share (and cannot
 * fake a warm start). Mirrors how each conjugate update reads its evidence.
 */
export function evidenceTrialCount(evidence: Evidence): number {
  switch (evidence.kind) {
    case 'binomial':
      return evidence.trials;
    case 'poisson':
      return evidence.count;
    case 'log_scale':
      return evidence.values.length;
  }
}

/** Clamp a number into [0,1]. Non-finite inputs clamp to 0 (the safe floor). */
function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Beta-Binomial conjugate update.
 *
 * Prior: Beta(α, β)
 * Evidence: k successes, n trials
 * Posterior: Beta(α + w*k, β + w*(n-k))
 *
 * w is the recency weight — older evidence contributes less.
 */
function updateBeta(prior: BetaPrior, evidence: Evidence, weight: number): PosteriorResult {
  let successes = 0;
  let trials = 0;

  if (evidence.kind === 'binomial') {
    successes = evidence.successes;
    trials = evidence.trials;
  } else if (evidence.kind === 'poisson') {
    // Approximate: treat count as successes, duration as trials
    successes = evidence.count;
    trials = Math.max(evidence.count, Math.ceil(evidence.duration));
  } else {
    // Log-scale: convert to pseudo-binomial via proportion above median
    const med = evidence.values.length > 0 ? sortedMedian(evidence.values) : 0;
    successes = evidence.values.filter((v) => v > med).length;
    trials = evidence.values.length;
  }

  const effectiveSuccesses = weight * successes;
  const effectiveTrials = weight * trials;

  const posterior: BetaPrior = {
    kind: 'beta',
    alpha: prior.alpha + effectiveSuccesses,
    beta: prior.beta + (effectiveTrials - effectiveSuccesses),
  };

  const pMean = priorMean(prior);
  const postMean = priorMean(posterior);
  const credibleInterval = betaCredibleInterval(posterior, 0.8);

  return {
    posterior,
    prediction: {
      estimate: postMean,
      lower: credibleInterval.lower,
      upper: credibleInterval.upper,
      confidence: priorConfidence(posterior),
      evidenceShift: postMean - pMean,
      priorMean: pMean,
      observationCount: trials,
    },
    effectiveSampleSize: posterior.alpha + posterior.beta,
  };
}

/**
 * Gamma-Poisson conjugate update.
 *
 * Prior: Gamma(shape, rate)
 * Evidence: n events in t time units
 * Posterior: Gamma(shape + w*n, rate + w*t)
 */
function updateGamma(prior: GammaPrior, evidence: Evidence, weight: number): PosteriorResult {
  let count = 0;
  let duration = 1;

  if (evidence.kind === 'poisson') {
    count = evidence.count;
    duration = evidence.duration;
  } else if (evidence.kind === 'binomial') {
    count = evidence.successes;
    duration = evidence.trials;
  } else {
    count = evidence.values.length;
    duration = 1;
  }

  const posterior: GammaPrior = {
    kind: 'gamma',
    shape: prior.shape + weight * count,
    rate: prior.rate + weight * duration,
  };

  const pMean = priorMean(prior);
  const postMean = priorMean(posterior);
  const credibleInterval = gammaCredibleInterval(posterior, 0.8);

  return {
    posterior,
    prediction: {
      estimate: postMean,
      lower: credibleInterval.lower,
      upper: credibleInterval.upper,
      confidence: priorConfidence(posterior),
      evidenceShift: postMean - pMean,
      priorMean: pMean,
      observationCount: count,
    },
    effectiveSampleSize: posterior.shape,
  };
}

/**
 * Log-Normal update with observed values.
 *
 * Prior: LogNormal(μ₀, σ₀)
 * Evidence: observed log-values with sample mean and variance
 * Posterior: LogNormal(μ_post, σ_post) via precision-weighted combination
 */
function updateLogNormal(
  prior: LogNormalPrior,
  evidence: Evidence,
  weight: number,
): PosteriorResult {
  let logValues: number[] = [];

  if (evidence.kind === 'log_scale') {
    logValues = evidence.values.filter((v) => v > 0).map(Math.log);
  } else if (evidence.kind === 'binomial') {
    // Not directly applicable; use prior unchanged
    return noUpdateResult(prior);
  } else {
    // Poisson → interpret count as a single observation
    if (evidence.count > 0) {
      logValues = [Math.log(evidence.count)];
    }
  }

  if (logValues.length === 0) {
    return noUpdateResult(prior);
  }

  const n = logValues.length;
  const sampleMean = logValues.reduce((a, b) => a + b, 0) / n;
  const sampleVar =
    n > 1
      ? logValues.reduce((sum, v) => sum + (v - sampleMean) ** 2, 0) / (n - 1)
      : prior.sigma * prior.sigma;

  // Precision-weighted combination (normal-normal conjugacy on log scale)
  const priorPrecision = 1 / (prior.sigma * prior.sigma);
  const dataPrecision = (weight * n) / sampleVar;

  const postPrecision = priorPrecision + dataPrecision;
  const postMu = (priorPrecision * prior.mu + dataPrecision * sampleMean) / postPrecision;
  const postSigma = Math.sqrt(1 / postPrecision);

  const posterior: LogNormalPrior = {
    kind: 'log_normal',
    mu: postMu,
    sigma: postSigma,
  };

  const pMean = priorMean(prior);
  const postMeanVal = priorMean(posterior);
  const credibleInterval = logNormalCredibleInterval(posterior, 0.8);

  return {
    posterior,
    prediction: {
      estimate: postMeanVal,
      lower: credibleInterval.lower,
      upper: credibleInterval.upper,
      confidence: priorConfidence(posterior),
      evidenceShift: postMeanVal - pMean,
      priorMean: pMean,
      observationCount: n,
    },
    effectiveSampleSize: postPrecision,
  };
}

// ─── Credible Interval Computation ────────────────────────────────────────

/** Approximate Beta credible interval using normal approximation. */
function betaCredibleInterval(dist: BetaPrior, level: number): { lower: number; upper: number } {
  const mean = dist.alpha / (dist.alpha + dist.beta);
  const variance = priorVariance(dist);
  const sd = Math.sqrt(variance);
  const z = normalQuantile((1 + level) / 2);
  return {
    lower: Math.max(0, mean - z * sd),
    upper: Math.min(1, mean + z * sd),
  };
}

/** Approximate Gamma credible interval. */
function gammaCredibleInterval(dist: GammaPrior, level: number): { lower: number; upper: number } {
  const mean = dist.shape / dist.rate;
  const variance = priorVariance(dist);
  const sd = Math.sqrt(variance);
  const z = normalQuantile((1 + level) / 2);
  return {
    lower: Math.max(0, mean - z * sd),
    upper: mean + z * sd,
  };
}

/** Log-Normal credible interval (exact on log scale). */
function logNormalCredibleInterval(
  dist: LogNormalPrior,
  level: number,
): { lower: number; upper: number } {
  const z = normalQuantile((1 + level) / 2);
  return {
    lower: Math.exp(dist.mu - z * dist.sigma),
    upper: Math.exp(dist.mu + z * dist.sigma),
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────

/** No-update fallback when evidence is incompatible with the prior type. */
function noUpdateResult(prior: LogNormalPrior): PosteriorResult {
  const mean = priorMean(prior);
  const ci = logNormalCredibleInterval(prior, 0.8);
  return {
    posterior: { ...prior },
    prediction: {
      estimate: mean,
      lower: ci.lower,
      upper: ci.upper,
      confidence: priorConfidence(prior),
      evidenceShift: 0,
      priorMean: mean,
      observationCount: 0,
    },
    effectiveSampleSize: 1 / (prior.sigma * prior.sigma),
  };
}

/** Sorted median helper. */
function sortedMedian(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Approximate inverse normal CDF (quantile function).
 * Uses Abramowitz & Stegun rational approximation.
 * Accurate to ~4.5e-4 for p in (0.5, 1).
 */
function normalQuantile(p: number): number {
  if (p <= 0.5) return -normalQuantile(1 - p);
  const t = Math.sqrt(-2 * Math.log(1 - p));
  const c0 = 2.515517;
  const c1 = 0.802853;
  const c2 = 0.010328;
  const d1 = 1.432788;
  const d2 = 0.189269;
  const d3 = 0.001308;
  return t - (c0 + c1 * t + c2 * t * t) / (1 + d1 * t + d2 * t * t + d3 * t * t * t);
}
