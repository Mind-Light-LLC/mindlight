/**
 * Evidence extraction — derives org-specific signals from a WorldModelSnapshot.
 *
 * This is the "adaptation" step from WorMI: given a specific org's historical
 * data, extract the observations that update sector priors into per-org
 * posteriors. The evidence is what makes generic sector knowledge specific.
 *
 * Evidence types map to conjugate updates:
 *   - BinomialEvidence (successes/trials) → updates BetaPrior
 *   - PoissonEvidence (count/duration) → updates GammaPrior
 *   - LogScaleEvidence (observed values) → updates LogNormalPrior
 */

import type { WorldModelSnapshot } from '../domain/snapshot.ts';
import type { PredictionDomain } from './priors.ts';

// ─── Evidence Types ───────────────────────────────────────────────────────

/**
 * Binomial evidence: X successes out of N trials.
 * Conjugate to Beta prior → Beta posterior.
 * Example: 3 grants awarded out of 12 submitted.
 */
export type BinomialEvidence = {
  kind: 'binomial';
  successes: number;
  trials: number;
};

/**
 * Poisson evidence: N events observed over T time units.
 * Conjugate to Gamma prior → Gamma posterior.
 * Example: 5 donations received in 3 months.
 */
export type PoissonEvidence = {
  kind: 'poisson';
  count: number;
  duration: number; // in the same time units as the prior's rate
};

/**
 * Log-scale evidence: observed numeric values (positive, skewed).
 * Updates LogNormal prior via sufficient statistics.
 * Example: donation amounts [100, 250, 500, 1000].
 */
export type LogScaleEvidence = {
  kind: 'log_scale';
  values: number[];
};

/** Union of evidence types. */
export type Evidence = BinomialEvidence | PoissonEvidence | LogScaleEvidence;

/**
 * A labeled evidence observation tied to a domain and prior.
 */
export type EvidenceObservation = {
  /** Which prior this updates. */
  priorId: string;
  /** The prediction domain. */
  domain: PredictionDomain;
  /** The extracted evidence data. */
  evidence: Evidence;
  /** How recent this evidence is (recency-weighted). */
  recencyWeight: number;
  /** Human-readable description of what was observed. */
  description: string;
};

// ─── Evidence Extraction Functions ────────────────────────────────────────

/**
 * Extract grant-related evidence from a snapshot.
 * Looks at the grant pipeline to compute win/loss rates and timing.
 */
export function extractGrantEvidence(snapshot: WorldModelSnapshot): EvidenceObservation[] {
  const observations: EvidenceObservation[] = [];
  const grants = snapshot.grants || [];

  // Grant award rate: count awarded vs total with final status
  const finalStatuses = ['awarded', 'declined'];
  const finalGrants = grants.filter((g) => finalStatuses.includes((g.status || '').toLowerCase()));
  const awarded = finalGrants.filter((g) => (g.status || '').toLowerCase() === 'awarded');

  if (finalGrants.length >= 2) {
    observations.push({
      priorId: 'grant_award_rate_general',
      domain: 'grant_outcomes',
      evidence: {
        kind: 'binomial',
        successes: awarded.length,
        trials: finalGrants.length,
      },
      recencyWeight: computeGrantRecency(finalGrants),
      description: `${awarded.length} awarded out of ${finalGrants.length} decided grants`,
    });
  }

  // Grant amount ratio: awarded amount / requested amount
  const withAmounts = awarded.filter(
    (g) =>
      typeof g.amountAwarded === 'number' &&
      g.amountAwarded > 0 &&
      typeof g.amountRequested === 'number' &&
      g.amountRequested > 0,
  );
  if (withAmounts.length >= 2) {
    const ratios = withAmounts.map(
      (g) => (g.amountAwarded as number) / (g.amountRequested as number),
    );
    observations.push({
      priorId: 'grant_amount_ratio',
      domain: 'grant_outcomes',
      evidence: {
        kind: 'binomial',
        // Model ratio as pseudo-successes: mean ratio × count
        successes: Math.round(ratios.reduce((a, b) => a + b, 0) * 10),
        trials: ratios.length * 10,
      },
      recencyWeight: 0.8,
      description: `Average award ratio: ${((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100).toFixed(0)}% of requested`,
    });
  }

  return observations;
}

/**
 * Extract donor behavior evidence from a snapshot.
 * Analyzes donation patterns for retention and upgrade signals.
 */
export function extractDonorEvidence(snapshot: WorldModelSnapshot): EvidenceObservation[] {
  const observations: EvidenceObservation[] = [];
  const donations = snapshot.donations || [];

  if (donations.length < 3) return observations;

  // Donor retention: count repeat donors
  const donorGifts = new Map<string, number>();
  for (const d of donations) {
    const key = d.donorId || d.donorName || d.id;
    donorGifts.set(key, (donorGifts.get(key) || 0) + 1);
  }

  const totalDonors = donorGifts.size;
  const repeatDonors = [...donorGifts.values()].filter((count) => count > 1).length;

  if (totalDonors >= 3) {
    observations.push({
      priorId: 'donor_retention_rate',
      domain: 'donor_behavior',
      evidence: {
        kind: 'binomial',
        successes: repeatDonors,
        trials: totalDonors,
      },
      recencyWeight: 0.9,
      description: `${repeatDonors} of ${totalDonors} donors gave more than once`,
    });
  }

  // Recurring donor retention (very high if they set up recurring)
  const recurringDonors = donations.filter((d) => d.type === 'recurring');
  if (recurringDonors.length >= 2) {
    // For recurring donors, we assume high retention unless we see cancellation
    observations.push({
      priorId: 'recurring_donor_retention',
      domain: 'donor_behavior',
      evidence: {
        kind: 'binomial',
        successes: recurringDonors.length,
        trials: recurringDonors.length + 1, // +1 phantom trial for conservatism
      },
      recencyWeight: 0.95,
      description: `${recurringDonors.length} active recurring donors`,
    });
  }

  // Donation amounts for growth estimation
  const completedDonations = donations.filter(
    (d) => d.status === 'completed' && typeof d.amount === 'number' && d.amount > 0,
  );
  if (completedDonations.length >= 3) {
    const amounts = completedDonations.map((d) => d.amount as number);
    observations.push({
      priorId: 'donor_gift_amount_growth',
      domain: 'donor_behavior',
      evidence: {
        kind: 'log_scale',
        values: amounts,
      },
      recencyWeight: 0.85,
      description: `${amounts.length} completed donations (median $${median(amounts).toFixed(0)})`,
    });
  }

  return observations;
}

/**
 * Extract campaign performance evidence from a snapshot.
 */
export function extractCampaignEvidence(snapshot: WorldModelSnapshot): EvidenceObservation[] {
  const observations: EvidenceObservation[] = [];
  const campaigns = snapshot.campaigns || [];

  // Goal achievement: campaigns that reached their goal vs total completed
  const completedCampaigns = campaigns.filter((c) => c.status === 'completed');

  if (completedCampaigns.length >= 2) {
    const goalMet = completedCampaigns.filter(
      (c) =>
        typeof c.goal === 'number' &&
        c.goal > 0 &&
        typeof c.raised === 'number' &&
        c.raised >= c.goal,
    );

    observations.push({
      priorId: 'campaign_goal_achievement',
      domain: 'campaign_performance',
      evidence: {
        kind: 'binomial',
        successes: goalMet.length,
        trials: completedCampaigns.length,
      },
      recencyWeight: 0.8,
      description: `${goalMet.length} of ${completedCampaigns.length} campaigns reached goal`,
    });
  }

  return observations;
}

/**
 * Extract program trajectory evidence from a snapshot.
 */
export function extractProgramEvidence(snapshot: WorldModelSnapshot): EvidenceObservation[] {
  const observations: EvidenceObservation[] = [];
  const programs = snapshot.programs || [];

  if (programs.length < 2) return observations;

  // Program continuation: count active vs inactive/completed
  const active = programs.filter((p) => p.status === 'active');
  const inactive = programs.filter((p) => p.status === 'inactive' || p.status === 'completed');

  if (active.length + inactive.length >= 2) {
    observations.push({
      priorId: 'program_continuation_rate',
      domain: 'program_trajectory',
      evidence: {
        kind: 'binomial',
        successes: active.length,
        trials: active.length + inactive.length,
      },
      recencyWeight: 0.9,
      description: `${active.length} active, ${inactive.length} inactive/archived programs`,
    });
  }

  return observations;
}

/**
 * Extract all evidence from a snapshot across all domains.
 * This is the main entry point for the evidence layer.
 */
export function extractAllEvidence(snapshot: WorldModelSnapshot): EvidenceObservation[] {
  return [
    ...extractGrantEvidence(snapshot),
    ...extractDonorEvidence(snapshot),
    ...extractCampaignEvidence(snapshot),
    ...extractProgramEvidence(snapshot),
  ];
}

// ─── Helpers ──────────────────────────────────────────────────────────────

/** Compute a recency weight for grants based on their dates. */
function computeGrantRecency(grants: Array<{ createdAt?: string; updatedAt?: string }>): number {
  if (grants.length === 0) return 0.5;
  const now = Date.now();
  const avgAge =
    grants.reduce((sum, g) => {
      const date = g.updatedAt || g.createdAt || '';
      const age = date ? (now - new Date(date).getTime()) / (1000 * 60 * 60 * 24 * 30) : 12;
      return sum + age;
    }, 0) / grants.length;

  // Decay: evidence older than 24 months gets weight 0.5, recent = 1.0
  return Math.max(0.5, 1 - avgAge / 48);
}

/** Compute median of a numeric array. */
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}
