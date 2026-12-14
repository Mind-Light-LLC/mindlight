/**
 * The four feasibility signals of the grant fit score: amount (0-15),
 * deadline (0-10), capacity (0-10), and data quality (0-5). Each returns its
 * sub-score, a reason, and an optional warning; `computeGrantFitScore` in
 * `../grantScoring.ts` combines them with the fit signals.
 */

import { clamp, safeNumber, safeString } from './primitives.ts';
import type {
  GrantScoreReason,
  GrantScoreWarning,
  GrantScoringInput,
  NonprofitScoringProfile,
} from './types.ts';

/** Amount fit (0-15) plus capacity warning when grant is far above org budget. */
export function scoreAmount(
  np: NonprofitScoringProfile,
  grant: GrantScoringInput,
): {
  score: number;
  reason: GrantScoreReason;
  warning: GrantScoreWarning | null;
} {
  const minPref = safeNumber(np.minGrantAmount);
  const maxPref = safeNumber(np.maxGrantAmount);
  const gMin = safeNumber(grant.amountMin);
  const gMax = safeNumber(grant.amountMax);
  const gCenter = gMax ?? gMin ?? null;
  const annual = safeNumber(np.annualBudget);

  if (gCenter == null) {
    return {
      score: 6,
      reason: {
        signal: 'amount_fit',
        strength: 0.4,
        detail: 'Grant amount not published.',
      },
      warning: { kind: 'data_gap', message: 'Grant amount missing: verify before pursuit.' },
    };
  }

  let inRange = true;
  if (minPref != null && gMax != null && gMax < minPref) inRange = false;
  if (maxPref != null && gMin != null && gMin > maxPref) inRange = false;

  let warning: GrantScoreWarning | null = null;
  if (annual != null && gCenter > annual * 5) {
    warning = {
      kind: 'amount',
      message: `Grant ceiling ($${Math.round(gCenter).toLocaleString()}) is more than 5× annual budget: capacity risk.`,
    };
  }

  if (inRange) {
    return {
      score: 15,
      reason: {
        signal: 'amount_fit',
        strength: 1,
        detail: `Grant amount ${gMin ? '$' + Math.round(gMin).toLocaleString() : ''}${gMin && gMax ? '–' : ''}${gMax ? '$' + Math.round(gMax).toLocaleString() : ''} fits target range.`,
      },
      warning,
    };
  }

  // Out of preferred range — give partial credit if not blocked.
  return {
    score: 6,
    reason: {
      signal: 'amount_fit',
      strength: 0.4,
      detail: 'Grant amount outside the org’s preferred range.',
    },
    warning,
  };
}

/** Deadline fit (0-10). Closer = lower score (less time to prepare). */
export function scoreDeadline(grant: GrantScoringInput): {
  score: number;
  reason: GrantScoreReason;
  warning: GrantScoreWarning | null;
} {
  if (!grant.deadline) {
    return {
      score: 6,
      reason: {
        signal: 'deadline_fit',
        strength: 0.6,
        detail: 'No deadline published: rolling or unknown.',
      },
      warning: null,
    };
  }
  const days = Math.ceil((new Date(grant.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (Number.isNaN(days)) {
    return {
      score: 5,
      reason: { signal: 'deadline_fit', strength: 0.5, detail: 'Deadline unparseable.' },
      warning: null,
    };
  }
  if (days < 0) {
    return {
      score: 0,
      reason: {
        signal: 'deadline_fit',
        strength: 0,
        detail: `Deadline passed ${Math.abs(days)} days ago.`,
      },
      warning: { kind: 'deadline', message: 'Deadline already passed.' },
    };
  }
  if (days <= 7) {
    return {
      score: 2,
      reason: {
        signal: 'deadline_fit',
        strength: 0.2,
        detail: `Only ${days} day${days === 1 ? '' : 's'} until deadline.`,
      },
      warning: {
        kind: 'deadline',
        message: `Tight timeline: ${days} day${days === 1 ? '' : 's'} until deadline; verify draft status.`,
      },
    };
  }
  if (days <= 21) {
    return {
      score: 6,
      reason: {
        signal: 'deadline_fit',
        strength: 0.6,
        detail: `${days} days until deadline.`,
      },
      warning: null,
    };
  }
  if (days <= 90) {
    return {
      score: 10,
      reason: {
        signal: 'deadline_fit',
        strength: 1,
        detail: `${days} days until deadline: healthy runway.`,
      },
      warning: null,
    };
  }
  return {
    score: 8,
    reason: {
      signal: 'deadline_fit',
      strength: 0.8,
      detail: `${days} days until deadline: long horizon.`,
    },
    warning: null,
  };
}

/** Capacity fit (0-10). Penalizes cost-share with no listed capacity, tiny staff vs huge grants. */
export function scoreCapacity(
  np: NonprofitScoringProfile,
  grant: GrantScoringInput,
): { score: number; reason: GrantScoreReason; warning: GrantScoreWarning | null } {
  const annual = safeNumber(np.annualBudget);
  const staff = safeNumber(np.staffCount);
  const gMax = safeNumber(grant.amountMax) ?? safeNumber(grant.amountMin);

  let score = 6;
  let strength = 0.6;
  const detailBits: string[] = [];

  if (annual != null && gMax != null) {
    const ratio = gMax / Math.max(1, annual);
    if (ratio <= 1) {
      score += 2;
      strength += 0.2;
      detailBits.push('grant ≤ annual budget');
    } else if (ratio <= 3) {
      score += 1;
      strength += 0.1;
      detailBits.push('grant up to 3× annual budget');
    } else if (ratio > 5) {
      score -= 3;
      strength -= 0.3;
      detailBits.push('grant much larger than annual budget');
    }
  }

  if (staff != null) {
    if (staff >= 5) {
      score += 1;
      strength += 0.05;
      detailBits.push(`${staff} staff`);
    } else if (staff <= 1) {
      score -= 1;
      strength -= 0.1;
      detailBits.push('very small team');
    }
  }

  let warning: GrantScoreWarning | null = null;
  if (grant.costSharing && (annual == null || annual < 100_000)) {
    warning = {
      kind: 'cost_share',
      message: 'Cost share required: confirm match capacity before pursuing.',
    };
    score -= 1;
    strength -= 0.1;
  }

  score = clamp(score, 0, 10);
  strength = clamp(strength, 0, 1);
  return {
    score,
    reason: {
      signal: 'capacity_fit',
      strength,
      detail: detailBits.length ? `Capacity check: ${detailBits.join(', ')}.` : 'Capacity unknown.',
    },
    warning,
  };
}

/** Data quality (0-5) — favor grants with clean records. */
export function scoreDataQuality(grant: GrantScoringInput): {
  score: number;
  reason: GrantScoreReason;
  warning: GrantScoreWarning | null;
} {
  const dq = safeNumber(grant.dataQualityScore);
  const isState = safeString(grant.grantType).toLowerCase() === 'state';
  if (dq == null) {
    return {
      score: isState ? 2 : 3,
      reason: {
        signal: 'data_quality',
        strength: isState ? 0.4 : 0.5,
        detail: isState
          ? 'State portal scrape: completeness unknown until enrichment.'
          : 'Data quality unknown.',
      },
      warning: null,
    };
  }

  /** Phase 3: state rows often land before Gemini NOFO enrichment; avoid burying viable leads. */
  const floor = isState && dq < 48 ? 48 : dq;
  const norm = Math.max(0, Math.min(1, floor / 100));

  let warning: GrantScoreWarning | null = null;
  if (norm < 0.4) {
    warning = { kind: 'data_gap', message: 'Sparse grant record: verify against funder site.' };
  } else if (isState && norm < 0.58) {
    warning = {
      kind: 'data_gap',
      message: 'State-listed opportunity: confirm details with the portal before applying.',
    };
  }

  return {
    score: Math.round(norm * 5),
    reason: {
      signal: 'data_quality',
      strength: norm,
      detail:
        dq !== floor || isState
          ? `Source data ~${Math.round(norm * 100)}% complete (state portal heuristic).`
          : `Source data ${Math.round(norm * 100)}% complete.`,
    },
    warning,
  };
}
