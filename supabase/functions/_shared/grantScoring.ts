/**
 * ═══════════════════════════════════════════════════════════════════════════
 * GRANT SCORING — Deterministic, multi-signal grant fit scoring.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Inputs (one nonprofit + one grant) → 0-100 score with structured reasons,
 * sub-scores, and dealbreaker warnings.
 *
 * Sub-scores (sum to 100):
 *   - missionFit          (0-30)  — embedding cosine OR keyword overlap
 *   - focusAreaOverlap    (0-15)  — Jaccard on focus_areas[]
 *   - geographicFit       (0-15)  — state/region match
 *   - amountFit           (0-15)  — grant ceiling vs preferred range
 *   - deadlineFit         (0-10)  — urgency vs capacity
 *   - capacityFit         (0-10)  — staff/budget vs grant size + cost share
 *   - dataQuality         (0-5)   — grant.data_quality_score normalized
 *
 * Decision band:
 *   - score ≥ 70 + no dealbreakers → "strong"
 *   - score 45-69 → "moderate"
 *   - score < 45 → "explore"
 *   - any dealbreaker → "blocked" (force review)
 *
 * Dealbreakers (not in 0-100; gate the recommendation):
 *   - Geography hard-mismatch (grant restricts to a state/region the org isn't in)
 *   - Amount well above org capacity (>5× annual budget)
 *   - Deadline ≤ 7 days AND no draft started
 *   - Cost share required AND org has no cash match capacity
 *
 * Layout: the fit signals (mission, focus areas, geography) and the combiner
 * live here. The feasibility signals (amount, deadline, capacity, data quality)
 * live in `grantScoring/feasibilitySignals.ts`, the shared coercion helpers in
 * `grantScoring/primitives.ts`, and the public types in `grantScoring/types.ts`,
 * re-exported below so importers keep one path.
 */

import { clamp, safeArray, safeString } from './grantScoring/primitives.ts';
import {
  scoreAmount,
  scoreCapacity,
  scoreDataQuality,
  scoreDeadline,
} from './grantScoring/feasibilitySignals.ts';
import type {
  GrantScoreReason,
  GrantScoreResult,
  GrantScoreWarning,
  GrantScoringInput,
  NonprofitScoringProfile,
} from './grantScoring/types.ts';

export type {
  GrantScoreReason,
  GrantScoreResult,
  GrantScoreWarning,
  GrantScoringInput,
  NonprofitScoringProfile,
} from './grantScoring/types.ts';

/** Cosine similarity for two equal-length vectors. Returns 0 on shape mismatch. */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) {
    return 0;
  }
  let dot = 0;
  let aMag = 0;
  let bMag = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    aMag += a[i] * a[i];
    bMag += b[i] * b[i];
  }
  const denom = Math.sqrt(aMag) * Math.sqrt(bMag);
  if (denom === 0) return 0;
  return Math.max(0, Math.min(1, dot / denom));
}

/** Jaccard similarity over two string arrays (case-insensitive, trimmed). */
export function jaccard(a: string[], b: string[]): number {
  const A = new Set(safeArray(a));
  const B = new Set(safeArray(b));
  if (A.size === 0 && B.size === 0) return 0;
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const v of A) if (B.has(v)) inter++;
  const union = A.size + B.size - inter;
  return union === 0 ? 0 : inter / union;
}

/** Cheap keyword overlap fallback when no embeddings are available. */
export function keywordOverlapScore(missionText: string, grantText: string): number {
  const tokens = (s: string): Set<string> => {
    const stop = new Set([
      'the',
      'and',
      'for',
      'our',
      'with',
      'this',
      'that',
      'from',
      'are',
      'you',
      'your',
      'will',
      'who',
      'have',
      'has',
      'had',
      'their',
      'they',
      'them',
      'about',
      'into',
      'over',
      'than',
      'then',
      'when',
      'where',
      'while',
      'into',
      'such',
      'each',
      'these',
      'those',
      'including',
    ]);
    const words = s
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 3 && !stop.has(t));
    return new Set(words);
  };
  const a = tokens(missionText);
  const b = tokens(grantText);
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const v of a) if (b.has(v)) inter++;
  return Math.min(1, inter / Math.min(a.size, b.size));
}

/** Mission fit (0-30). Uses embedding cosine when both sides have one, else keyword overlap. */
function scoreMissionFit(
  np: NonprofitScoringProfile,
  grant: GrantScoringInput,
): { score: number; reason: GrantScoreReason } {
  const npEmb = Array.isArray(np.missionEmbedding) ? np.missionEmbedding : null;
  const gEmb = Array.isArray(grant.embedding) ? grant.embedding : null;
  if (npEmb && gEmb && npEmb.length === gEmb.length && npEmb.length > 0) {
    const sim = cosineSimilarity(npEmb, gEmb);
    const score = Math.round(sim * 30);
    return {
      score,
      reason: {
        signal: 'mission_fit',
        strength: sim,
        detail: `Mission alignment ${Math.round(sim * 100)}% (semantic).`,
      },
    };
  }

  const missionText = [
    safeString(np.mission),
    safeArray(np.focusAreas).join(' '),
    safeArray(np.preferredFocusAreas).join(' '),
  ]
    .filter(Boolean)
    .join(' ');
  const grantText = [
    safeString(grant.title),
    safeString(grant.aiGrantSummary || grant.summary || grant.description),
    safeArray(grant.focusAreas).join(' '),
  ]
    .filter(Boolean)
    .join(' ');
  if (!missionText || !grantText) {
    return {
      score: 0,
      reason: {
        signal: 'mission_fit',
        strength: 0,
        detail: 'Mission alignment unknown: missing mission text or grant description.',
      },
    };
  }
  const overlap = keywordOverlapScore(missionText, grantText);
  const score = Math.round(overlap * 30);
  return {
    score,
    reason: {
      signal: 'mission_fit',
      strength: overlap,
      detail: `Mission alignment ${Math.round(overlap * 100)}% (keyword).`,
    },
  };
}

/** Focus-area overlap (0-15). */
function scoreFocusAreas(
  np: NonprofitScoringProfile,
  grant: GrantScoringInput,
): { score: number; reason: GrantScoreReason } {
  const npAreas = [...safeArray(np.focusAreas), ...safeArray(np.preferredFocusAreas)];
  const gAreas = safeArray(grant.focusAreas);
  if (npAreas.length === 0 || gAreas.length === 0) {
    return {
      score: 0,
      reason: {
        signal: 'focus_area_overlap',
        strength: 0,
        detail: 'No focus areas to compare.',
      },
    };
  }
  const j = jaccard(npAreas, gAreas);
  const score = Math.round(j * 15);
  const matches = npAreas.filter((a) => gAreas.includes(a));
  return {
    score,
    reason: {
      signal: 'focus_area_overlap',
      strength: j,
      detail:
        matches.length > 0
          ? `Shared focus areas: ${matches.slice(0, 3).join(', ')}.`
          : 'Focus areas do not overlap.',
    },
  };
}

/** Geographic fit (0-15) with hard-mismatch dealbreaker. */
function scoreGeographic(
  np: NonprofitScoringProfile,
  grant: GrantScoringInput,
): {
  score: number;
  reason: GrantScoreReason;
  warning: GrantScoreWarning | null;
} {
  const npState = safeString(np.state).toUpperCase();
  const gFocus = safeArray(grant.geographicFocus).map((s) => s.toUpperCase());
  const gState = safeString(grant.state).toUpperCase();

  if (gFocus.length === 0 && !gState) {
    return {
      score: 8,
      reason: {
        signal: 'geographic_fit',
        strength: 0.55,
        detail: 'Grant has no geographic restriction noted (assumed national).',
      },
      warning: null,
    };
  }

  const stateMatch =
    Boolean(npState) &&
    (gFocus.includes(npState) ||
      gFocus.includes('US') ||
      gFocus.includes('USA') ||
      gState === npState);

  const nationalish =
    gFocus.includes('NATIONAL') || gFocus.includes('US') || gFocus.includes('USA');

  if (stateMatch || nationalish) {
    return {
      score: 15,
      reason: {
        signal: 'geographic_fit',
        strength: 1,
        detail: stateMatch ? `Eligible in ${npState}.` : 'National scope: eligible.',
      },
      warning: null,
    };
  }

  // Hard mismatch — funder restricts to other states.
  if (gFocus.length > 0 || gState) {
    return {
      score: 0,
      reason: {
        signal: 'geographic_fit',
        strength: 0,
        detail: `Funder restricted to ${(gFocus.length ? gFocus : [gState]).slice(0, 3).join(', ')}.`,
      },
      warning: {
        kind: 'geography',
        message: `Geographic mismatch: grant targets ${(gFocus.length ? gFocus : [gState])
          .slice(0, 3)
          .join(', ')}; org operates in ${npState || 'unspecified state'}.`,
      },
    };
  }

  return {
    score: 6,
    reason: {
      signal: 'geographic_fit',
      strength: 0.4,
      detail: 'Geographic fit unclear.',
    },
    warning: null,
  };
}

/** Combine all signals into a 0-100 fit score with reasons + warnings. */
export function computeGrantFitScore(
  np: NonprofitScoringProfile,
  grant: GrantScoringInput,
): GrantScoreResult {
  const mission = scoreMissionFit(np, grant);
  const focus = scoreFocusAreas(np, grant);
  const geo = scoreGeographic(np, grant);
  const amount = scoreAmount(np, grant);
  const deadline = scoreDeadline(grant);
  const capacity = scoreCapacity(np, grant);
  const dq = scoreDataQuality(grant);

  const total = clamp(
    mission.score +
      focus.score +
      geo.score +
      amount.score +
      deadline.score +
      capacity.score +
      dq.score,
    0,
    100,
  );

  const warnings: GrantScoreWarning[] = [];
  if (geo.warning) warnings.push(geo.warning);
  if (amount.warning) warnings.push(amount.warning);
  if (deadline.warning) warnings.push(deadline.warning);
  if (capacity.warning) warnings.push(capacity.warning);
  if (dq.warning) warnings.push(dq.warning);

  const hasDealbreaker = warnings.some(
    (w) =>
      w.kind === 'geography' ||
      (w.kind === 'deadline' && /already passed/i.test(w.message)) ||
      (w.kind === 'amount' && /5× annual budget/i.test(w.message)),
  );

  let band: GrantScoreResult['band'];
  if (hasDealbreaker) band = 'blocked';
  else if (total >= 70) band = 'strong';
  else if (total >= 45) band = 'moderate';
  else band = 'explore';

  const reasons: GrantScoreReason[] = [
    mission.reason,
    focus.reason,
    geo.reason,
    amount.reason,
    deadline.reason,
    capacity.reason,
    dq.reason,
  ];

  return {
    grantId: grant.id,
    total,
    band,
    subscores: {
      missionFit: mission.score,
      focusAreaOverlap: focus.score,
      geographicFit: geo.score,
      amountFit: amount.score,
      deadlineFit: deadline.score,
      capacityFit: capacity.score,
      dataQuality: dq.score,
    },
    reasons,
    warnings,
    hasDealbreaker,
  };
}

/** Sort grants by total score desc, with dealbreakers pushed to the bottom. */
export function rankGrantFitResults(results: GrantScoreResult[]): GrantScoreResult[] {
  return [...results].sort((a, b) => {
    if (a.hasDealbreaker !== b.hasDealbreaker) return a.hasDealbreaker ? 1 : -1;
    return b.total - a.total;
  });
}
