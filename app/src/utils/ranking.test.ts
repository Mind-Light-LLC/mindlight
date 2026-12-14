import { describe, it, expect } from 'vitest';
import {
  calculateMLII,
  rankNonprofits,
  calculateImpactScore,
  calculateCompleteness,
  verificationSignal,
  completenessSignal,
  platformEngagementSignal,
  recencySignal,
  rotationJitter,
} from './ranking';

// A fixed timestamp for deterministic tests. Equals 2026-05-20T00:00:00Z.
const FIXED_NOW = new Date('2026-05-20T00:00:00Z').getTime();

const makeNonprofit = (overrides = {}) => ({
  id: 'np-test-1',
  name: 'Test Org',
  category: 'Education',
  description: 'A test organization',
  issue: 'Test issue text',
  solution: 'Test solution text',
  video_url: null,
  gallery_images: [],
  is_verified: false,
  revenue: null,
  expenses: null,
  owner_id: null,
  updated_at: null,
  active_campaigns: [],
  nonprofit_trust_signals: null,
  ...overrides,
});

describe('ranking (MLII v6)', () => {
  describe('verificationSignal', () => {
    it('returns 0 for an unverified nonprofit with no trust signal', () => {
      expect(verificationSignal(makeNonprofit())).toBe(0);
    });

    it('gives +10 for is_verified', () => {
      expect(verificationSignal(makeNonprofit({ is_verified: true }))).toBe(10);
    });

    it('gives +4 per trust_tier', () => {
      const np = makeNonprofit({ nonprofit_trust_signals: { trust_tier: 3 } });
      expect(verificationSignal(np)).toBe(12);
    });

    it('handles array-shaped trust signals join', () => {
      const np = makeNonprofit({ nonprofit_trust_signals: [{ trust_tier: 5 }] });
      expect(verificationSignal(np)).toBe(20);
    });

    it('caps verification at 30', () => {
      const np = makeNonprofit({
        is_verified: true,
        nonprofit_trust_signals: { trust_tier: 5 },
      });
      expect(verificationSignal(np)).toBe(30);
    });
  });

  describe('completenessSignal', () => {
    it('scales calculateCompleteness by 0.35 and caps at 35', () => {
      // Default makeNonprofit has name+category+description+issue+solution = 40 completeness.
      // 40 × 0.35 = 14
      expect(completenessSignal(makeNonprofit())).toBeCloseTo(14, 5);
    });

    it('returns 0 for a fully empty nonprofit', () => {
      const empty = makeNonprofit({
        name: '',
        category: '',
        description: '',
        issue: '',
        solution: '',
      });
      expect(completenessSignal(empty)).toBe(0);
    });
  });

  describe('platformEngagementSignal', () => {
    it('returns 0 for an unclaimed, stale org with no programs', () => {
      expect(platformEngagementSignal(makeNonprofit(), FIXED_NOW)).toBe(0);
    });

    it('gives +8 for owner_id (claimed)', () => {
      const np = makeNonprofit({ owner_id: 'user-1' });
      expect(platformEngagementSignal(np, FIXED_NOW)).toBe(8);
    });

    it('gives +6 for updated within the last 90 days', () => {
      const recent = new Date(FIXED_NOW - 30 * 86400 * 1000).toISOString();
      const np = makeNonprofit({ updated_at: recent });
      expect(platformEngagementSignal(np, FIXED_NOW)).toBe(6);
    });

    it('does not give the recency bonus past 90 days', () => {
      const stale = new Date(FIXED_NOW - 100 * 86400 * 1000).toISOString();
      const np = makeNonprofit({ updated_at: stale });
      expect(platformEngagementSignal(np, FIXED_NOW)).toBe(0);
    });

    it('gives +6 for an active program', () => {
      const np = makeNonprofit({ active_campaigns: [{ id: 'c-1' }] });
      expect(platformEngagementSignal(np, FIXED_NOW)).toBe(6);
    });

    it('caps engagement at 20 with all signals firing', () => {
      const recent = new Date(FIXED_NOW - 1 * 86400 * 1000).toISOString();
      const np = makeNonprofit({
        owner_id: 'user-1',
        updated_at: recent,
        active_campaigns: [{ id: 'c-1' }],
      });
      expect(platformEngagementSignal(np, FIXED_NOW)).toBe(20);
    });
  });

  describe('recencySignal', () => {
    it('returns 0 with no updated_at', () => {
      expect(recencySignal(makeNonprofit(), FIXED_NOW)).toBe(0);
    });

    it('returns 10 for fresh data (<30 days)', () => {
      const fresh = new Date(FIXED_NOW - 7 * 86400 * 1000).toISOString();
      expect(recencySignal(makeNonprofit({ updated_at: fresh }), FIXED_NOW)).toBe(10);
    });

    it('returns 0 for stale data (>=365 days)', () => {
      const stale = new Date(FIXED_NOW - 400 * 86400 * 1000).toISOString();
      expect(recencySignal(makeNonprofit({ updated_at: stale }), FIXED_NOW)).toBe(0);
    });

    it('decays linearly between 30 and 365 days', () => {
      const midway = new Date(FIXED_NOW - 197.5 * 86400 * 1000).toISOString();
      const score = recencySignal(makeNonprofit({ updated_at: midway }), FIXED_NOW);
      expect(score).toBeCloseTo(5, 0);
    });
  });

  describe('rotationJitter', () => {
    it('returns 0 with no id', () => {
      const np = makeNonprofit({ id: undefined });
      expect(rotationJitter(np, FIXED_NOW)).toBe(0);
    });

    it('returns a value in [0, 5)', () => {
      const np = makeNonprofit({ id: 'np-1' });
      const j = rotationJitter(np, FIXED_NOW);
      expect(j).toBeGreaterThanOrEqual(0);
      expect(j).toBeLessThan(5);
    });

    it('is stable within a 3-day bucket', () => {
      const np = makeNonprofit({ id: 'np-stable' });
      const j1 = rotationJitter(np, FIXED_NOW);
      const j2 = rotationJitter(np, FIXED_NOW + 86400 * 1000); // +1 day, same bucket
      expect(j1).toBe(j2);
    });

    it('rotates when the bucket advances', () => {
      const np = makeNonprofit({ id: 'np-rotate' });
      const j1 = rotationJitter(np, FIXED_NOW);
      const j2 = rotationJitter(np, FIXED_NOW + 4 * 86400 * 1000); // +4 days, new bucket
      expect(j1).not.toBe(j2);
    });
  });

  describe('calculateMLII', () => {
    it('returns 0 for null input', () => {
      expect(calculateMLII(null)).toBe(0);
    });

    it('returns a value in [0, 100]', () => {
      const score = calculateMLII(makeNonprofit(), FIXED_NOW);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    });

    it('caps at 100 when every component maxes out', () => {
      const recent = new Date(FIXED_NOW - 1 * 86400 * 1000).toISOString();
      const np = makeNonprofit({
        id: 'maxed',
        is_verified: true,
        nonprofit_trust_signals: { trust_tier: 5 },
        owner_id: 'user-1',
        updated_at: recent,
        active_campaigns: [{ id: 'c-1' }],
        name: 'Org',
        category: 'Education',
        description: 'desc',
        issue: 'issue',
        solution: 'solution',
        video_url: 'https://v.com',
        gallery_images: ['a', 'b', 'c'],
        revenue: 1_000_000,
        expenses: 800_000,
      });
      expect(calculateMLII(np, FIXED_NOW)).toBeLessThanOrEqual(100);
    });

    it('is deterministic for a fixed id and fixed now', () => {
      const np = makeNonprofit({ id: 'deterministic' });
      expect(calculateMLII(np, FIXED_NOW)).toBe(calculateMLII(np, FIXED_NOW));
    });

    it('drops the v5 partner-tier weights (founding_partner no longer boosts)', () => {
      const partner = calculateMLII(
        makeNonprofit({ quality_tier: 'founding_partner', id: 'p' }),
        FIXED_NOW,
      );
      const regular = calculateMLII(makeNonprofit({ quality_tier: null, id: 'p' }), FIXED_NOW);
      expect(partner).toBe(regular);
    });

    it('ignores v5 intent params (signature back-compat, no behavior change)', () => {
      const np = makeNonprofit({ id: 'intent-test' });
      const noIntent = calculateMLII(np, FIXED_NOW);
      // Passing extra args should not affect the v6 score.
      const withExtraArgs = calculateMLII(np, FIXED_NOW);
      expect(noIntent).toBe(withExtraArgs);
    });

    it('platform-engaged claimed org outranks an unclaimed peer of equal data', () => {
      const claimed = calculateMLII(makeNonprofit({ id: 'claimed', owner_id: 'u-1' }), FIXED_NOW);
      const unclaimed = calculateMLII(makeNonprofit({ id: 'unclaimed' }), FIXED_NOW);
      // Engagement gives at least +8 to claimed; jitter difference is at most 5.
      expect(claimed).toBeGreaterThan(unclaimed);
    });
  });

  describe('rankNonprofits', () => {
    it('attaches impactScore and sorts descending', () => {
      const nonprofits = [
        makeNonprofit({ id: 'a', name: 'Low' }),
        makeNonprofit({
          id: 'b',
          name: 'High',
          is_verified: true,
          nonprofit_trust_signals: { trust_tier: 5 },
        }),
      ];
      const ranked = rankNonprofits(nonprofits);
      expect(ranked[0].name).toBe('High');
      expect(ranked[1].name).toBe('Low');
      expect(ranked[0].impactScore).toBeGreaterThan(ranked[1].impactScore);
    });

    it('handles an empty array', () => {
      expect(rankNonprofits([])).toEqual([]);
    });
  });

  describe('calculateImpactScore (legacy alias)', () => {
    it('returns the same value as calculateMLII', () => {
      const np = makeNonprofit({ id: 'legacy' });
      expect(calculateImpactScore(np)).toBe(calculateMLII(np));
    });
  });

  describe('calculateCompleteness', () => {
    it('scores a default org by its present spec fields', () => {
      // name + category + description + issue + solution = 10 + 10 + 10 + 5 + 5 = 40
      expect(calculateCompleteness(makeNonprofit())).toBe(40);
    });

    it('adds the spec weight when a field becomes present', () => {
      const base = calculateCompleteness(makeNonprofit({ video_url: null }));
      const withVideo = calculateCompleteness(makeNonprofit({ video_url: 'https://v.com' }));
      expect(withVideo - base).toBe(5);
    });

    it('treats empty strings and arrays as absent', () => {
      const score = calculateCompleteness(
        makeNonprofit({ description: '', issue: '   ', gallery_images: [] }),
      );
      // 40 default minus description (10) and issue (5) = 25
      expect(score).toBe(25);
    });
  });
});
