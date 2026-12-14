/**
 * Planning goals — what a nonprofit is optimizing for.
 *
 * A Goal represents a desired outcome the organization wants to achieve.
 * The planning layer evaluates candidate strategies against goals to
 * recommend the best course of action.
 *
 * Goals are domain-specific to nonprofits:
 *   - Financial sustainability (grow revenue, reduce burn rate)
 *   - Programmatic growth (expand programs, deepen impact)
 *   - Fundraising effectiveness (improve grant win rate, donor retention)
 *   - Organizational capacity (grow team, improve efficiency)
 *
 * Each goal has a scoring function that evaluates a snapshot against the goal,
 * producing a 0-1 score indicating how well the state satisfies the goal.
 */

import type { WorldModelSnapshot } from '../domain/snapshot.ts';
import type { OrgRollup } from '../domain/snapshot.ts';

// ─── Goal Types ───────────────────────────────────────────────────────────

/**
 * The domain a goal targets — maps to prediction domains.
 */
export type GoalDomain =
  'revenue' | 'grants' | 'donors' | 'programs' | 'capacity' | 'sustainability';

/**
 * Time horizon for planning.
 */
export type PlanningHorizon = 'short' | 'medium' | 'long';

/**
 * A planning goal — what the org wants to achieve.
 */
export type PlanningGoal = {
  /** Unique identifier for this goal. */
  id: string;
  /** Human-readable goal name. */
  name: string;
  /** Why this goal matters. */
  rationale: string;
  /** Which domain this goal targets. */
  domain: GoalDomain;
  /** Planning time horizon. */
  horizon: PlanningHorizon;
  /** Priority weight (0-1). Higher = more important in multi-goal optimization. */
  weight: number;
  /**
   * Scoring function — evaluates how well a snapshot satisfies this goal.
   * Returns 0-1 where 0 = not met at all, 1 = fully achieved.
   */
  score: (snapshot: WorldModelSnapshot) => number;
  /**
   * Target value (optional) — the specific numeric target.
   * Used for progress tracking and narrative generation.
   */
  target?: { metric: string; value: number; unit: string };
};

// ─── Goal Catalog ─────────────────────────────────────────────────────────

/**
 * Helpers to safely access rollup values.
 */
function getRollup(snapshot: WorldModelSnapshot): OrgRollup {
  return (
    snapshot.orgRollup ?? {
      activePrograms: 0,
      openGrantApplications: 0,
      awardedGrantApplications: 0,
      donations90dCount: 0,
      donations90dSum: 0,
      upcomingEvents30d: 0,
    }
  );
}

/**
 * Standard goal: Increase grant win rate.
 * Scores based on awarded / (awarded + declined) ratio.
 */
export function createGrantWinRateGoal(targetRate: number = 0.3): PlanningGoal {
  return {
    id: 'increase_grant_win_rate',
    name: 'Increase Grant Win Rate',
    rationale:
      'Higher grant success rate means more funding with less wasted effort on unsuccessful applications.',
    domain: 'grants',
    horizon: 'medium',
    weight: 0.8,
    target: { metric: 'grant_win_rate', value: targetRate, unit: 'ratio' },
    score: (snapshot) => {
      const awarded = snapshot.grants.filter((g) => g.status === 'awarded').length;
      const terminal = snapshot.grants.filter(
        (g) => g.status === 'awarded' || g.status === 'declined',
      ).length;
      if (terminal === 0) return 0.5; // No data — neutral
      const rate = awarded / terminal;
      return Math.min(1, rate / targetRate);
    },
  };
}

/**
 * Standard goal: Grow total revenue (donations + grants awarded).
 */
export function createRevenueGrowthGoal(targetAmount: number = 100000): PlanningGoal {
  return {
    id: 'grow_revenue',
    name: 'Grow Total Revenue',
    rationale: 'More revenue enables expanded programs and organizational sustainability.',
    domain: 'revenue',
    horizon: 'medium',
    weight: 0.9,
    target: { metric: 'total_revenue', value: targetAmount, unit: 'USD' },
    score: (snapshot) => {
      const donationRevenue = snapshot.donations
        .filter((d) => d.status === 'completed')
        .reduce((sum, d) => sum + (d.amount ?? 0), 0);
      const grantRevenue = snapshot.grants
        .filter((g) => g.status === 'awarded')
        .reduce((sum, g) => sum + (g.amountAwarded ?? 0), 0);
      const total = donationRevenue + grantRevenue;
      return Math.min(1, total / targetAmount);
    },
  };
}

/**
 * Standard goal: Improve donor retention.
 * Scores based on repeat donor ratio.
 */
export function createDonorRetentionGoal(targetRate: number = 0.5): PlanningGoal {
  return {
    id: 'improve_donor_retention',
    name: 'Improve Donor Retention',
    rationale:
      'Retaining donors is 5-7x cheaper than acquiring new ones and provides predictable revenue.',
    domain: 'donors',
    horizon: 'medium',
    weight: 0.7,
    target: { metric: 'donor_retention_rate', value: targetRate, unit: 'ratio' },
    score: (snapshot) => {
      const donorIds = new Set(snapshot.donations.filter((d) => d.donorId).map((d) => d.donorId!));
      if (donorIds.size === 0) return 0.5;

      let repeatDonors = 0;
      for (const donorId of donorIds) {
        const count = snapshot.donations.filter((d) => d.donorId === donorId).length;
        if (count > 1) repeatDonors++;
      }
      const rate = repeatDonors / donorIds.size;
      return Math.min(1, rate / targetRate);
    },
  };
}

/**
 * Standard goal: Expand program portfolio.
 */
export function createProgramGrowthGoal(targetCount: number = 5): PlanningGoal {
  return {
    id: 'expand_programs',
    name: 'Expand Program Portfolio',
    rationale:
      'More active programs means broader mission impact and diversified service delivery.',
    domain: 'programs',
    horizon: 'long',
    weight: 0.6,
    target: { metric: 'active_programs', value: targetCount, unit: 'count' },
    score: (snapshot) => {
      const active = snapshot.programs.filter((p) => p.status === 'active').length;
      return Math.min(1, active / targetCount);
    },
  };
}

/**
 * Standard goal: Achieve financial sustainability (diversified funding).
 * Measures how diversified the funding sources are (no single source > 50%).
 */
export function createSustainabilityGoal(): PlanningGoal {
  return {
    id: 'financial_sustainability',
    name: 'Achieve Financial Sustainability',
    rationale: 'Diversified funding prevents catastrophic loss when any single source dries up.',
    domain: 'sustainability',
    horizon: 'long',
    weight: 0.85,
    score: (snapshot) => {
      const rollup = getRollup(snapshot);
      const grantRevenue = snapshot.grants
        .filter((g) => g.status === 'awarded')
        .reduce((sum, g) => sum + (g.amountAwarded ?? 0), 0);
      const donorRevenue = snapshot.donations
        .filter((d) => d.status === 'completed')
        .reduce((sum, d) => sum + (d.amount ?? 0), 0);
      const totalRevenue = grantRevenue + donorRevenue;

      if (totalRevenue === 0) return 0.3; // No revenue — low score

      // Score based on diversity: ideal is ~50/50 grants/donations
      const grantShare = grantRevenue / totalRevenue;
      const donorShare = donorRevenue / totalRevenue;
      const diversityScore = 1 - Math.abs(grantShare - donorShare);

      // Also factor in having multiple programs (capacity resilience)
      const programDiversity = Math.min(1, rollup.activePrograms / 3);

      return diversityScore * 0.7 + programDiversity * 0.3;
    },
  };
}

/**
 * Standard goal: Build organizational capacity (team growth).
 */
export function createCapacityGoal(targetTeamSize: number = 8): PlanningGoal {
  return {
    id: 'build_capacity',
    name: 'Build Organizational Capacity',
    rationale: 'A larger, more capable team enables deeper program execution and scaling.',
    domain: 'capacity',
    horizon: 'long',
    weight: 0.5,
    target: { metric: 'team_size', value: targetTeamSize, unit: 'members' },
    score: (snapshot) => {
      const activeTeam = snapshot.team.filter((t) => t.status === 'active').length;
      return Math.min(1, activeTeam / targetTeamSize);
    },
  };
}

// ─── Goal Set Utilities ───────────────────────────────────────────────────

/**
 * A balanced goal set for a typical nonprofit.
 * Adjustable targets make it adaptable to org size.
 */
export function createDefaultGoalSet(options?: {
  revenueTarget?: number;
  grantWinTarget?: number;
  donorRetentionTarget?: number;
  programTarget?: number;
  teamTarget?: number;
}): PlanningGoal[] {
  return [
    createRevenueGrowthGoal(options?.revenueTarget ?? 100000),
    createGrantWinRateGoal(options?.grantWinTarget ?? 0.3),
    createDonorRetentionGoal(options?.donorRetentionTarget ?? 0.5),
    createProgramGrowthGoal(options?.programTarget ?? 5),
    createSustainabilityGoal(),
    createCapacityGoal(options?.teamTarget ?? 8),
  ];
}

/**
 * Compute an aggregate goal score for a snapshot against a set of goals.
 * Returns weighted average (0-1).
 */
export function scoreSnapshot(
  snapshot: WorldModelSnapshot,
  goals: PlanningGoal[],
): { overall: number; byGoal: Map<string, number> } {
  const byGoal = new Map<string, number>();
  let weightedSum = 0;
  let totalWeight = 0;

  for (const goal of goals) {
    const score = goal.score(snapshot);
    byGoal.set(goal.id, score);
    weightedSum += score * goal.weight;
    totalWeight += goal.weight;
  }

  const overall = totalWeight > 0 ? weightedSum / totalWeight : 0;
  return { overall, byGoal };
}
