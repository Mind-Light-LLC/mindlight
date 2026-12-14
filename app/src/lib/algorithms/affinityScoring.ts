/**
 * ═══════════════════════════════════════════════════════════════════════════
 * GIVING SUMMARY ENGINE — Descriptive recency / frequency / monetary + engagement
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * This is a DESCRIPTIVE summary of a donor's PAST giving. It combines four
 * observed dimensions of behavior that has already happened:
 *   1. Recency    (30%) — How recently they last gave
 *   2. Frequency  (25%) — How often they have given
 *   3. Monetary   (25%) — Total giving relative to peer group
 *   4. Engagement (20%) — Multi-channel touchpoints, campaign diversity
 *
 * It summarizes behavior only. It does NOT predict, forecast, or rank a donor's
 * likelihood of giving again. Every label and insight describes what has
 * already occurred, never what will occur.
 *
 * Outputs:
 *   - score:       0–100 numeric summary of past giving behavior
 *   - tier:        'champion' | 'aligned' | 'warm' | 'cold' | 'lapsed' | 'unknown'
 *   - riskLevel:   'safe' | 'watch' | 'at-risk' | 'lapsed' | 'unknown'
 *
 * NO RECORDED GIFT IS NOT A LAPSED DONOR. `daysSince` returns 9999 for a null
 * date, which fed straight into `determineRisk`'s `days > 365` branch, so every
 * CRM contact imported without giving history scored 'lapsed' — silently, and
 * in three places at once: the Directory badge read "Lapsed" in red, the saved
 * "at-risk and lapsed" segment swept all of them in, and Today's retention
 * signal (share of donors not flagged lapsed) printed 0% on an org whose
 * headline in the same card said the donor base was current. A contact nobody
 * has a gift for has no recency to judge, so both labels are 'unknown' and the
 * downstream reader is told to ask for giving history rather than shown a
 * verdict derived from its absence. Same class of bug as the monetary
 * percentile note in `scoreDonor` below, which was found and fixed first.
 *   - factors:     { recency, frequency, monetary, engagement } individual scores
 *   - insights:    string[] — human-readable descriptive insights
 *
 * Usage:
 *   import { scoreDonor, scoreDonorList, TIERS } from '@lib/algorithms/affinityScoring';
 *   const result = scoreDonor(donor, allDonors);
 */

// ─── TIER DEFINITIONS ──────────────────────────────────────────────────
export const TIERS = {
  champion: { label: 'Champion', color: '#D4AF37', min: 80, icon: 'crown' },
  aligned: { label: 'Engaged', color: '#22c55e', min: 60, icon: 'heart-handshake' },
  warm: { label: 'Warm', color: '#3b82f6', min: 40, icon: 'sun' },
  cold: { label: 'Cooling', color: '#94a3b8', min: 20, icon: 'cloud' },
  lapsed: { label: 'Lapsed', color: '#ef4444', min: 0, icon: 'alert-triangle' },
  // Not a rung on the ladder: the absence of one. Neutral grey on purpose, so a
  // contact with no giving history never reads as a judgement about the donor.
  unknown: { label: 'No giving history', color: '#94a3b8', min: 0, icon: 'help-circle' },
};

export const RISK_LEVELS = {
  safe: { label: 'Current', color: '#22c55e', icon: 'circle-check' },
  watch: { label: 'Check in soon', color: '#f59e0b', icon: 'clock' },
  'at-risk': { label: 'Reaching out', color: '#ef4444', icon: 'heart-handshake' },
  lapsed: { label: 'Lapsed', color: '#6b7280', icon: 'moon' },
  unknown: { label: 'No giving history', color: '#94a3b8', icon: 'help-circle' },
};

// ─── WEIGHT CONFIGURATION ──────────────────────────────────────────────
const WEIGHTS = {
  recency: 0.3,
  frequency: 0.25,
  monetary: 0.25,
  engagement: 0.2,
};

// ─── HELPER: Days since a date ─────────────────────────────────────────
const daysSince = (dateStr) => {
  if (!dateStr) return 9999;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 9999;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24)));
};

// ─── RECENCY SCORE (0–100) ─────────────────────────────────────────────
// Recent gift = higher score. Decay over 365 days.
const scoreRecency = (lastGiftDate) => {
  const days = daysSince(lastGiftDate);
  if (days <= 7) return 100;
  if (days <= 30) return 95;
  if (days <= 60) return 85;
  if (days <= 90) return 75;
  if (days <= 180) return 55;
  if (days <= 365) return 30;
  if (days <= 730) return 10;
  return 0;
};

// ─── FREQUENCY SCORE (0–100) ───────────────────────────────────────────
// Based on gifts per year + consistency
const scoreFrequency = (giftCount, firstGiftDate, lastGiftDate) => {
  if (giftCount <= 0) return 0;
  if (giftCount === 1) return 15;

  const spanDays = Math.max(1, daysSince(firstGiftDate) - daysSince(lastGiftDate));
  const spanYears = Math.max(0.1, spanDays / 365);
  const giftsPerYear = giftCount / spanYears;

  if (giftsPerYear >= 12) return 100; // monthly+
  if (giftsPerYear >= 6) return 85; // bi-monthly
  if (giftsPerYear >= 4) return 70; // quarterly
  if (giftsPerYear >= 2) return 55; // semi-annual
  if (giftsPerYear >= 1) return 40; // annual
  return 20;
};

// ─── MONETARY SCORE (0–100) ────────────────────────────────────────────
// Percentile-based within the donor pool
const scoreMonetary = (totalGiven, percentile) => {
  // percentile is 0–1 (e.g., 0.95 = top 5%)
  const base = Math.min(100, percentile * 100);

  // Bonus for large absolute amounts
  let bonus = 0;
  if (totalGiven >= 100000) bonus = 20;
  else if (totalGiven >= 50000) bonus = 15;
  else if (totalGiven >= 10000) bonus = 10;
  else if (totalGiven >= 5000) bonus = 5;
  else if (totalGiven >= 1000) bonus = 2;

  return Math.min(100, base + bonus);
};

// ─── ENGAGEMENT SCORE (0–100) ──────────────────────────────────────────
// Campaign diversity + source diversity + recurrence
const scoreEngagement = (donor) => {
  let score = 0;

  // Campaign diversity (0–40 points)
  const campaignCount = (donor.campaigns || []).length;
  score += Math.min(40, campaignCount * 15);

  // Source diversity (0–30 points)
  const sourceCount = (donor.sources || []).length;
  score += Math.min(30, sourceCount * 15);

  // Has email = contactable (0–15 points)
  if (donor.email) score += 15;

  // Multi-year giver (0–15 points)
  const firstDays = daysSince(donor.firstGift);
  if (firstDays > 730)
    score += 15; // 2+ years
  else if (firstDays > 365)
    score += 10; // 1+ year
  else if (firstDays > 180) score += 5; // 6+ months

  return Math.min(100, score);
};

// ─── DETERMINE RISK LEVEL ──────────────────────────────────────────────
// A missing gift date is NOT an old one. `daysSince(null)` is the sentinel 9999,
// which every threshold below happily compares against; this guard has to come
// before them or "no data" reads as "worst case".
const determineRisk = (lastGiftDate, frequency, score) => {
  if (!lastGiftDate) return 'unknown';
  const days = daysSince(lastGiftDate);

  if (days > 365) return 'lapsed';
  if (days > 180 || (score < 30 && days > 90)) return 'at-risk';
  if (days > 90 || score < 50) return 'watch';
  return 'safe';
};

// ─── DETERMINE TIER ────────────────────────────────────────────────────
const determineTier = (score) => {
  if (score >= 80) return 'champion';
  if (score >= 60) return 'aligned';
  if (score >= 40) return 'warm';
  if (score >= 20) return 'cold';
  return 'lapsed';
};

// ─── GENERATE INSIGHTS ─────────────────────────────────────────────────
const generateInsights = (donor, factors, riskLevel, _tier) => {
  const insights = [];

  // Recency insights. Guarded on a real date first: `daysSince(null)` is 9999,
  // which rendered as "Lapsed — last gift was 333 months ago" on contacts that
  // have never had a gift recorded at all.
  if (!donor.lastGift) {
    insights.push('No giving history on record yet');
  } else {
    const days = daysSince(donor.lastGift);
    if (days <= 30) {
      insights.push('Active donor — gave within the last 30 days');
    } else if (days > 180 && days <= 365) {
      insights.push(`No gift in ${Math.round(days / 30)} months — a check-in may be timely`);
    } else if (days > 365) {
      insights.push(`Lapsed — last gift was ${Math.round(days / 30)} months ago`);
    }
  }

  // Frequency insights
  if (factors.frequency >= 70) {
    insights.push('Gives on a consistent cadence');
  } else if (donor.giftCount === 1) {
    insights.push('First-time donor — the second-gift window is the key moment');
  }

  // Monetary insights
  if (factors.monetary >= 80) {
    insights.push(`Among your largest lifetime givers — $${donor.totalGiven.toLocaleString()}`);
  }

  // Engagement insights
  if ((donor.campaigns || []).length >= 3) {
    insights.push(`Has given across ${donor.campaigns.length} campaigns`);
  }

  // Risk-specific
  if (riskLevel === 'at-risk') {
    insights.push('Going quiet — a warm check-in may help');
  }

  return insights;
};

// ─── WEALTH INDICATORS ─────────────────────────────────────────────────
// Derived from giving patterns (no external API needed)
export const estimateWealthIndicator = (donor) => {
  const { totalGiven, avgGift, giftCount } = donor;

  // Giving-based wealth estimation
  // Rule of thumb: donors typically give 1-3% of their capacity
  const estimatedCapacity = avgGift ? avgGift * 40 : totalGiven * 20;

  let level = 'unknown';
  let label = 'Not enough data';

  if (avgGift >= 10000 || totalGiven >= 50000) {
    level = 'major';
    label = 'Top giving band';
  } else if (avgGift >= 1000 || totalGiven >= 10000) {
    level = 'mid';
    label = 'Mid giving band';
  } else if (avgGift >= 100 || totalGiven >= 1000) {
    level = 'emerging';
    label = 'Emerging giver';
  } else if (giftCount >= 1) {
    level = 'grassroots';
    label = 'Grassroots giver';
  }

  return {
    level,
    label,
    estimatedCapacity: Math.round(estimatedCapacity),
    confidenceNote:
      'Estimated from giving history only. This is not verified wealth and not a prediction of future giving.',
  };
};

// ─── GIVING VELOCITY ───────────────────────────────────────────────────
// Measures if donor is increasing or decreasing their giving
export const calculateGivingVelocity = (donations = []) => {
  if (donations.length < 2) return { trend: 'neutral', percentage: 0, label: 'New Donor' };

  // Sort by date
  const sorted = [...donations].sort(
    (a, b) => Number(new Date(a.created_at)) - Number(new Date(b.created_at)),
  );

  // Split into halves
  const mid = Math.floor(sorted.length / 2);
  const firstHalf = sorted.slice(0, mid);
  const secondHalf = sorted.slice(mid);

  const firstAvg = firstHalf.reduce((s, d) => s + parseFloat(d.amount || 0), 0) / firstHalf.length;
  const secondAvg =
    secondHalf.reduce((s, d) => s + parseFloat(d.amount || 0), 0) / secondHalf.length;

  if (firstAvg === 0) return { trend: 'up', percentage: 100, label: 'Growing' };

  const change = ((secondAvg - firstAvg) / firstAvg) * 100;

  if (change > 15) return { trend: 'up', percentage: Math.round(change), label: 'Growing' };
  if (change < -15) return { trend: 'down', percentage: Math.round(change), label: 'Declining' };
  return { trend: 'stable', percentage: Math.round(change), label: 'Steady' };
};

// ═══════════════════════════════════════════════════════════════════════════
// PUBLIC API
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Score a single donor in context of all donors.
 *
 * @param {Object} donor - Aggregated donor object (from DonorCRMTable grouping)
 * @param {Object[]} allDonors - All donors for percentile calculation
 * @returns {Object} { score, tier, riskLevel, factors, insights, wealth, velocity }
 */
export const scoreDonor = (donor, allDonors = []) => {
  // Monetary percentile by how many donors gave strictly less, NOT by position
  // in a sorted array. Sorting by totalGiven leaves every tie in input order,
  // so an org whose giving history has not been imported yet (every donor at
  // $0) got a full 0-to-1 spread of percentiles derived from nothing but the
  // list's own ordering, and the tier badge read as a real engagement signal.
  // Counting strictly-lower donors makes ties tie, which is the honest answer.
  const gaveLess = allDonors.filter((d) => (d.totalGiven || 0) < (donor.totalGiven || 0)).length;
  const percentile = allDonors.length > 0 ? gaveLess / allDonors.length : 0.5;

  // Individual factor scores
  const factors = {
    recency: scoreRecency(donor.lastGift),
    frequency: scoreFrequency(donor.giftCount, donor.firstGift, donor.lastGift),
    monetary: scoreMonetary(donor.totalGiven, percentile),
    engagement: scoreEngagement(donor),
  };

  // Weighted composite
  const score = Math.round(
    factors.recency * WEIGHTS.recency +
      factors.frequency * WEIGHTS.frequency +
      factors.monetary * WEIGHTS.monetary +
      factors.engagement * WEIGHTS.engagement,
  );

  // A contact with no recorded gift has no giving to tier. Scoring one anyway
  // put it at the bottom of the ladder, which the Directory rendered as a red
  // "Lapsed" badge on people who had never been asked for anything.
  const hasRecordedGift = (donor.giftCount || 0) > 0;
  const tier = hasRecordedGift ? determineTier(score) : 'unknown';
  const riskLevel = determineRisk(donor.lastGift, factors.frequency, score);
  const insights = generateInsights(donor, factors, riskLevel, tier);
  const wealth = estimateWealthIndicator(donor);

  return {
    score,
    tier,
    tierConfig: TIERS[tier],
    riskLevel,
    riskConfig: RISK_LEVELS[riskLevel],
    factors,
    insights,
    wealth,
  };
};

/**
 * Score an entire donor list. Returns donors with their scores attached.
 *
 * @param {Object[]} donors - Array of aggregated donor objects
 * @returns {Object[]} donors with .affinity property added
 */
export const scoreDonorList = (donors = []) => {
  return donors.map((donor) => ({
    ...donor,
    affinity: scoreDonor(donor, donors),
  }));
};
