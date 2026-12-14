/**
 * Domain priors — sector-wide base rates for nonprofit outcome prediction.
 *
 * These represent the "meta-knowledge" of the nonprofit sector: what is
 * typical across all organizations. Individual org data conditions these
 * priors into posterior predictions (Bayesian updating in bayesian.ts).
 *
 * The WorMI paper calls this the "prototype" layer — domain-specific world
 * models that encode what's generally true before observing a specific agent.
 * Here, our "prototypes" are statistical priors from the nonprofit sector.
 *
 * Source: Sector benchmarks derived from GuideStar/Candid data, foundation
 * annual reports, and nonprofit CRM aggregate statistics. These are
 * conservative estimates that can be refined as Mind Light accumulates
 * longitudinal data from the transparency directory.
 */

import type { ISODateTime } from '../domain/types.ts';

// ─── Prior Types ──────────────────────────────────────────────────────────

/**
 * A probability distribution parameterized as a Beta distribution.
 * Beta(alpha, beta) is conjugate to binomial observations, making it
 * natural for "X out of N succeeded" evidence.
 *
 * Mean = alpha / (alpha + beta)
 * Strength = alpha + beta (higher = more confident prior)
 */
export type BetaPrior = {
  kind: 'beta';
  alpha: number;
  beta: number;
};

/**
 * A rate prior modeled as a Gamma distribution.
 * Gamma(shape, rate) is conjugate to Poisson observations, natural for
 * "events per time period" predictions.
 *
 * Mean = shape / rate
 */
export type GammaPrior = {
  kind: 'gamma';
  shape: number;
  rate: number;
};

/**
 * A monetary amount prior modeled as Log-Normal.
 * LogNormal(mu, sigma) works well for dollar amounts which are
 * positive and right-skewed.
 *
 * Median = exp(mu)
 * Mean = exp(mu + sigma²/2)
 */
export type LogNormalPrior = {
  kind: 'log_normal';
  mu: number;
  sigma: number;
};

/** Union of supported prior distribution types. */
export type PriorDistribution = BetaPrior | GammaPrior | LogNormalPrior;

/**
 * A domain prior — a named sector-wide base rate for a specific outcome.
 * The metadata tracks source, confidence, and staleness.
 */
export type DomainPrior = {
  /** Unique identifier for this prior (e.g., "grant_award_rate"). */
  id: string;
  /** Human-readable name for display. */
  name: string;
  /** What this prior predicts. */
  description: string;
  /** The statistical distribution encoding the prior belief. */
  distribution: PriorDistribution;
  /** Domain this prior applies to. */
  domain: PredictionDomain;
  /** Where this prior was derived from. */
  source: string;
  /** When this prior was last calibrated/updated. */
  calibratedAt: ISODateTime;
  /** Applicable org characteristics (empty = universal). */
  applicableWhen: PriorCondition[];
};

/** Prediction domains the system covers. */
export type PredictionDomain =
  | 'grant_outcomes'
  | 'donor_behavior'
  | 'campaign_performance'
  | 'program_trajectory'
  | 'financial_health';

/** Conditions that determine which prior applies to an org. */
export type PriorCondition = {
  field: string;
  operator: 'eq' | 'gt' | 'lt' | 'gte' | 'lte' | 'in';
  value: unknown;
};

// ─── Sector Prior Catalog ─────────────────────────────────────────────────

/**
 * The canonical sector prior catalog.
 *
 * These base rates represent what's typical across the nonprofit sector.
 * They serve as the starting point for per-org Bayesian updating.
 *
 * The numbers come from nonprofit sector research:
 * - Grant success rates: ~20-25% average across all foundations
 * - Donor retention: ~45% average (AFP Fundraising Effectiveness Project)
 * - Campaign goal achievement: ~65% reach stated goal
 * - Program continuation: ~85% of active programs continue year-to-year
 *
 * Beta distribution parameters are set so the mean matches the sector
 * average and the strength (alpha + beta) reflects our confidence.
 * Lower strength = more easily updated by org-specific evidence.
 */
export const SECTOR_PRIOR_CATALOG: DomainPrior[] = [
  // ── Grant Outcomes ────────────────────────────────────────────────────
  {
    id: 'grant_award_rate_general',
    name: 'General Grant Award Rate',
    description: 'Probability that a submitted grant application is awarded',
    distribution: { kind: 'beta', alpha: 5, beta: 20 }, // mean ~0.20
    domain: 'grant_outcomes',
    source: 'Nonprofit sector aggregate (Foundation Center data)',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [],
  },
  {
    id: 'grant_award_rate_established',
    name: 'Established Org Grant Award Rate',
    description: 'Grant award rate for orgs with 5+ years and prior awards',
    distribution: { kind: 'beta', alpha: 7, beta: 18 }, // mean ~0.28
    domain: 'grant_outcomes',
    source: 'Nonprofit sector aggregate (orgs with track record)',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [
      { field: 'foundedYear', operator: 'lte', value: 2021 },
      { field: 'hasAwardedGrants', operator: 'eq', value: true },
    ],
  },
  {
    id: 'grant_amount_ratio',
    name: 'Grant Award Amount Ratio',
    description: 'Ratio of amount awarded to amount requested (when awarded)',
    distribution: { kind: 'beta', alpha: 17, beta: 3 }, // mean ~0.85
    domain: 'grant_outcomes',
    source: 'Foundation Center award vs request analysis',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [],
  },
  {
    id: 'grant_timeline_months',
    name: 'Grant Decision Timeline',
    description: 'Expected months from submission to decision',
    distribution: { kind: 'gamma', shape: 9, rate: 3 }, // mean ~3 months
    domain: 'grant_outcomes',
    source: 'Foundation response time benchmarks',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [],
  },

  // ── Donor Behavior ────────────────────────────────────────────────────
  {
    id: 'donor_retention_rate',
    name: 'Donor Retention Rate',
    description: 'Probability that a donor gives again within 12 months',
    distribution: { kind: 'beta', alpha: 9, beta: 11 }, // mean ~0.45
    domain: 'donor_behavior',
    source: 'AFP Fundraising Effectiveness Project 2025',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [],
  },
  {
    id: 'recurring_donor_retention',
    name: 'Recurring Donor Retention Rate',
    description: 'Retention rate for donors who set up recurring gifts',
    distribution: { kind: 'beta', alpha: 16, beta: 4 }, // mean ~0.80
    domain: 'donor_behavior',
    source: 'AFP recurring donor benchmark',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [],
  },
  {
    id: 'donor_upgrade_rate',
    name: 'Donor Upgrade Rate',
    description: 'Probability a retained donor increases their gift amount',
    distribution: { kind: 'beta', alpha: 3, beta: 12 }, // mean ~0.20
    domain: 'donor_behavior',
    source: 'Nonprofit donor lifecycle benchmarks',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [],
  },
  {
    id: 'donor_gift_amount_growth',
    name: 'Donor Gift Amount Growth',
    description: 'Log-scale growth factor when a donor upgrades',
    distribution: { kind: 'log_normal', mu: 0.25, sigma: 0.4 }, // median ~$1.28x
    domain: 'donor_behavior',
    source: 'Nonprofit CRM aggregate gift progression',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [],
  },

  // ── Campaign Performance ──────────────────────────────────────────────
  {
    id: 'campaign_goal_achievement',
    name: 'Campaign Goal Achievement Rate',
    description: 'Probability that a campaign reaches its stated fundraising goal',
    distribution: { kind: 'beta', alpha: 13, beta: 7 }, // mean ~0.65
    domain: 'campaign_performance',
    source: 'Nonprofit fundraising campaign benchmarks',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [],
  },
  {
    id: 'campaign_donor_conversion',
    name: 'Campaign New Donor Conversion',
    description: 'Rate at which campaign outreach converts to new donors',
    distribution: { kind: 'beta', alpha: 2, beta: 38 }, // mean ~0.05
    domain: 'campaign_performance',
    source: 'Direct mail and digital campaign response rates',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [],
  },

  // ── Program Trajectory ────────────────────────────────────────────────
  {
    id: 'program_continuation_rate',
    name: 'Program Year-over-Year Continuation',
    description: 'Probability an active program remains active next fiscal year',
    distribution: { kind: 'beta', alpha: 17, beta: 3 }, // mean ~0.85
    domain: 'program_trajectory',
    source: 'Nonprofit program lifecycle research',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [],
  },
  {
    id: 'program_growth_rate',
    name: 'Program Budget Growth Rate',
    description: 'Year-over-year budget growth for continuing programs',
    distribution: { kind: 'log_normal', mu: 0.05, sigma: 0.2 }, // median ~5% growth
    domain: 'program_trajectory',
    source: 'Nonprofit program budget trend analysis',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [],
  },

  // ── Financial Health ──────────────────────────────────────────────────
  {
    id: 'revenue_diversification_risk',
    name: 'Revenue Concentration Risk',
    description: 'Probability of >20% revenue drop when top source is >50% of income',
    distribution: { kind: 'beta', alpha: 7, beta: 13 }, // mean ~0.35
    domain: 'financial_health',
    source: 'Nonprofit financial sustainability research',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [{ field: 'topSourceRevenueShare', operator: 'gt', value: 0.5 }],
  },
  {
    id: 'operating_reserve_months',
    name: 'Operating Reserve Target',
    description: 'Expected months of operating reserve for healthy nonprofits',
    distribution: { kind: 'gamma', shape: 12, rate: 4 }, // mean ~3 months
    domain: 'financial_health',
    source: 'Nonprofit Finance Fund benchmarks',
    calibratedAt: '2026-01-01T00:00:00Z',
    applicableWhen: [],
  },
];

// ─── Prior Retrieval ──────────────────────────────────────────────────────

/** Get all priors for a specific prediction domain. */
export function getPriorsByDomain(domain: PredictionDomain): DomainPrior[] {
  return SECTOR_PRIOR_CATALOG.filter((p) => p.domain === domain);
}

/** Get a specific prior by ID. */
export function getPriorById(id: string): DomainPrior | undefined {
  return SECTOR_PRIOR_CATALOG.find((p) => p.id === id);
}

/**
 * Select the most applicable prior for an org given its characteristics.
 *
 * This is the "prototype retrieval" step from WorMI: given an org's
 * features, select the sector prior that best matches. More specific
 * priors (with applicableWhen conditions) are preferred over general ones.
 *
 * Returns the most specific matching prior, or the general one if no
 * conditions match.
 */
export function selectApplicablePrior(
  domain: PredictionDomain,
  priorId: string,
  orgFeatures: Record<string, unknown>,
): DomainPrior | undefined {
  const domainPriors = SECTOR_PRIOR_CATALOG.filter(
    (p) => p.domain === domain && p.id.startsWith(priorId.split('_').slice(0, -1).join('_')),
  );

  // Score each prior by how many conditions it matches
  let bestPrior: DomainPrior | undefined;
  let bestScore = -1;

  for (const prior of domainPriors) {
    if (prior.applicableWhen.length === 0) {
      // General prior — always a candidate, but lowest priority
      if (bestScore < 0) {
        bestPrior = prior;
        bestScore = 0;
      }
      continue;
    }

    const allMatch = prior.applicableWhen.every((cond) => evaluateCondition(cond, orgFeatures));

    if (allMatch && prior.applicableWhen.length > bestScore) {
      bestPrior = prior;
      bestScore = prior.applicableWhen.length;
    }
  }

  return bestPrior;
}

/** Evaluate a single PriorCondition against org features. */
function evaluateCondition(condition: PriorCondition, features: Record<string, unknown>): boolean {
  const value = features[condition.field];
  if (value === undefined || value === null) return false;

  switch (condition.operator) {
    case 'eq':
      return value === condition.value;
    case 'gt':
      return typeof value === 'number' && value > (condition.value as number);
    case 'lt':
      return typeof value === 'number' && value < (condition.value as number);
    case 'gte':
      return typeof value === 'number' && value >= (condition.value as number);
    case 'lte':
      return typeof value === 'number' && value <= (condition.value as number);
    case 'in':
      return Array.isArray(condition.value) && condition.value.includes(value);
    default:
      return false;
  }
}

/** Compute the mean of a prior distribution. */
export function priorMean(dist: PriorDistribution): number {
  switch (dist.kind) {
    case 'beta':
      return dist.alpha / (dist.alpha + dist.beta);
    case 'gamma':
      return dist.shape / dist.rate;
    case 'log_normal':
      return Math.exp(dist.mu + (dist.sigma * dist.sigma) / 2);
  }
}

/** Compute the variance of a prior distribution. */
export function priorVariance(dist: PriorDistribution): number {
  switch (dist.kind) {
    case 'beta': {
      const ab = dist.alpha + dist.beta;
      return (dist.alpha * dist.beta) / (ab * ab * (ab + 1));
    }
    case 'gamma':
      return dist.shape / (dist.rate * dist.rate);
    case 'log_normal': {
      const s2 = dist.sigma * dist.sigma;
      return (Math.exp(s2) - 1) * Math.exp(2 * dist.mu + s2);
    }
  }
}

/** Confidence level (0-1) based on distribution precision. Lower variance = higher confidence. */
export function priorConfidence(dist: PriorDistribution): number {
  switch (dist.kind) {
    case 'beta':
      // Strength = alpha + beta; normalize against a "fully confident" prior of 100+
      return Math.min(1, (dist.alpha + dist.beta) / 100);
    case 'gamma':
      return Math.min(1, dist.shape / 50);
    case 'log_normal':
      // Lower sigma = more confident; sigma of 0.1 is very confident
      return Math.max(0, 1 - dist.sigma);
  }
}
