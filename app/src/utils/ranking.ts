/**
 * MIND LIGHT IMPACT INDEX (MLII) V6 - TRANSPARENCY-FIRST
 *
 * A continuous 0-100 discovery score for every nonprofit. Drives map cluster
 * representation, search ordering, and homepage curation. The score itself is
 * internal-only; the public methodology lives at Trust > MLII.
 *
 * Composition (max 100):
 *   verification_signal   0-30   verified + trust_tier depth
 *   completeness_signal   0-35   spec-driven data completeness
 *   platform_engagement   0-20   claimed + active steward + active program
 *   recency_signal        0-10   linear decay from updated_at
 *   rotation_jitter       0-5    stable per (id, 3-day bucket) for variety
 *
 * v6 deliberately does NOT use:
 *   - Partner-tier weights (founding_partner / video_partner). Those are
 *     business-relationship signals, not impact, and live on the card as a
 *     separate badge instead.
 *   - Tactical/empathetic persona variations. Those encoded socio-economic
 *     bias (revenue thresholds, video presence) and have moved to MatchScore.
 *   - Impact-per-dollar metrics. Deferred to v7 once outcome data exists.
 */

import nonprofitSpec from '../config/nonprofit-spec.json';

const SPEC_FIELDS = Array.isArray(nonprofitSpec?.fields) ? nonprofitSpec.fields : [];

const isFieldPresent = (value) => {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'number') return Number.isFinite(value) && value !== 0;
  return true;
};

/**
 * Weighted data completeness (0-100) against the canonical nonprofit spec.
 * Shared "showcase-ready" definition with the scraper and Phil's world model.
 */
export const calculateCompleteness = (nonprofit) =>
  SPEC_FIELDS.reduce(
    (sum, field) => (isFieldPresent(nonprofit?.[field.column]) ? sum + (field.weight || 0) : sum),
    0,
  );

/**
 * Trust tier from the embedded `nonprofit_trust_signals` join. The join may
 * arrive as a single row, an array (Supabase relationship shape), or null.
 * Returns 0 when absent so the score degrades gracefully.
 */
function readTrustTier(nonprofit): number {
  const raw = nonprofit?.nonprofit_trust_signals ?? nonprofit?.trust_tier;
  if (raw == null) return 0;
  if (Array.isArray(raw)) {
    const row = raw[0];
    const tier = typeof row?.trust_tier === 'number' ? row.trust_tier : 0;
    return Math.max(0, Math.min(5, tier));
  }
  if (typeof raw === 'number') return Math.max(0, Math.min(5, raw));
  const tier = typeof raw?.trust_tier === 'number' ? raw.trust_tier : 0;
  return Math.max(0, Math.min(5, tier));
}

/**
 * Verification signal (0-30).
 *   is_verified         +10
 *   trust_tier × 4      0-20  (trust_tier 0-5)
 */
export function verificationSignal(nonprofit): number {
  let score = 0;
  if (nonprofit?.is_verified || nonprofit?.isVerified) score += 10;
  score += readTrustTier(nonprofit) * 4;
  return Math.min(30, score);
}

/**
 * Completeness signal (0-35). Spec-driven completeness scaled to the v6 cap.
 */
export function completenessSignal(nonprofit): number {
  return Math.min(35, calculateCompleteness(nonprofit) * 0.35);
}

/**
 * Platform engagement (0-20). The flywheel signal: orgs that claim, steward,
 * and run programs through Mind Light surface first.
 *   claimed (owner_id)              +8
 *   active steward (edited <90d)    +6
 *   active program (campaign/event) +6
 */
export function platformEngagementSignal(nonprofit, now: number = Date.now()): number {
  let score = 0;
  if (nonprofit?.owner_id) score += 8;

  const updatedAt = nonprofit?.updated_at ?? nonprofit?.updatedAt;
  if (updatedAt) {
    const updatedMs = new Date(updatedAt).getTime();
    if (Number.isFinite(updatedMs)) {
      const daysSince = (now - updatedMs) / (1000 * 60 * 60 * 24);
      if (daysSince < 90) score += 6;
    }
  }

  const activeCampaigns = Array.isArray(nonprofit?.active_campaigns)
    ? nonprofit.active_campaigns.length
    : 0;
  if (activeCampaigns > 0) score += 6;

  return Math.min(20, score);
}

/**
 * Recency signal (0-10). Linear decay: 10 at <30 days, 0 at >=365 days.
 * Stale data ranks lower than fresh, independent of completeness.
 */
export function recencySignal(nonprofit, now: number = Date.now()): number {
  const updatedAt = nonprofit?.updated_at ?? nonprofit?.updatedAt;
  if (!updatedAt) return 0;
  const updatedMs = new Date(updatedAt).getTime();
  if (!Number.isFinite(updatedMs)) return 0;

  const daysSince = (now - updatedMs) / (1000 * 60 * 60 * 24);
  if (daysSince <= 30) return 10;
  if (daysSince >= 365) return 0;
  // Linear from 10 at day 30 to 0 at day 365.
  return Math.max(0, 10 - ((daysSince - 30) / 335) * 10);
}

/**
 * FNV-1a 32-bit hash → uniform float in [0, 1). Deterministic for a given
 * seed. Used to derive stable per-org rotation jitter.
 */
function fnv1a(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 2 ** 32;
}

const THREE_DAYS_SECONDS = 60 * 60 * 24 * 3;

/**
 * Rotation jitter (0-5). Stable for a given org during a 3-day window,
 * rotates when the bucket advances. Lets unclaimed orgs cycle through the
 * "featured" slot without letting them outrank claimed/verified peers.
 */
export function rotationJitter(nonprofit, now: number = Date.now()): number {
  const id = nonprofit?.id;
  if (!id) return 0;
  const bucket = Math.floor(now / 1000 / THREE_DAYS_SECONDS);
  return fnv1a(`${id}_${bucket}`) * 5;
}

/**
 * The v6 Mind Light Impact Index. 0-100 composite. Internal-only.
 */
export const calculateMLII = (nonprofit, now: number = Date.now()): number => {
  if (!nonprofit) return 0;
  const total =
    verificationSignal(nonprofit) +
    completenessSignal(nonprofit) +
    platformEngagementSignal(nonprofit, now) +
    recencySignal(nonprofit, now) +
    rotationJitter(nonprofit, now);
  return Math.min(100, Math.max(0, total));
};

/**
 * Rank nonprofits by MLII descending. Used by search results, homepage
 * curation, map cluster-rep ordering.
 */
export const rankNonprofits = (nonprofits, _searchQuery = '', _intent = null) => {
  const now = Date.now();
  return nonprofits
    .map((np) => ({
      ...np,
      impactScore: calculateMLII(np, now),
    }))
    .sort((a, b) => b.impactScore - a.impactScore);
};

/**
 * Legacy alias. v5 had a `(nonprofit, query)` signature; v6 ignores query
 * because intent-aware ranking moved to a separate MatchScore (to be added).
 */
export const calculateImpactScore = (nonprofit, _query = '') => calculateMLII(nonprofit);
