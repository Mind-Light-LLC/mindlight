/**
 * The one thing this file is for: a contact with no recorded gift must never be
 * scored as a lapsed donor.
 *
 * `daysSince(null)` returns the sentinel 9999, and every recency threshold in
 * this module compares against it happily, so before this test existed an org
 * that had imported a contact list but not a gift file saw all of its people
 * labelled "Lapsed" in red, swept into the saved "at-risk and lapsed" segment,
 * and counted as churn by Today's retention signal.
 */

import { describe, it, expect } from 'vitest';
import { scoreDonor, scoreDonorList, RISK_LEVELS, TIERS } from './affinityScoring';

const giftless = {
  name: 'Imported Contact',
  email: 'contact@example.org',
  totalGiven: 0,
  giftCount: 0,
  firstGift: null,
  lastGift: null,
  sources: ['mindlight'],
  campaigns: [],
};

const recentDonor = {
  name: 'Real Donor',
  email: 'donor@example.org',
  totalGiven: 500,
  giftCount: 2,
  firstGift: new Date(Date.now() - 200 * 86400000).toISOString(),
  lastGift: new Date(Date.now() - 5 * 86400000).toISOString(),
  sources: ['stripe'],
  campaigns: [],
};

describe('a contact with no recorded gift', () => {
  it('is not risk-scored as lapsed', () => {
    const { riskLevel } = scoreDonor(giftless, [giftless]);
    expect(riskLevel).toBe('unknown');
    expect(riskLevel).not.toBe('lapsed');
  });

  it('is not tiered as lapsed', () => {
    const { tier } = scoreDonor(giftless, [giftless]);
    expect(tier).toBe('unknown');
    expect(tier).not.toBe('lapsed');
  });

  it('resolves a label rather than an undefined config', () => {
    const { riskConfig, tierConfig } = scoreDonor(giftless, [giftless]);
    expect(riskConfig).toBe(RISK_LEVELS.unknown);
    expect(tierConfig).toBe(TIERS.unknown);
    expect(riskConfig.label).toBe('No giving history');
  });

  it('never claims a last gift date it does not have', () => {
    const { insights } = scoreDonor(giftless, [giftless]);
    // 9999 / 30 = 333, which is what the old branch printed.
    expect(insights.join(' ')).not.toMatch(/333 months/);
    expect(insights).toContain('No giving history on record yet');
  });
});

describe('a donor with real gifts is unaffected', () => {
  it('still scores a normal risk level', () => {
    const { riskLevel } = scoreDonor(recentDonor, [recentDonor, giftless]);
    expect(riskLevel).toBe('safe');
  });

  it('still earns a real tier', () => {
    const { tier } = scoreDonor(recentDonor, [recentDonor, giftless]);
    expect(tier).not.toBe('unknown');
  });
});

describe('a whole imported list with no giving history', () => {
  it('produces zero lapsed donors, not a full sweep', () => {
    const list = Array.from({ length: 50 }, (_, i) => ({
      ...giftless,
      email: `contact${i}@example.org`,
    }));
    const scored = scoreDonorList(list);
    const lapsed = scored.filter((d) => d.affinity.riskLevel === 'lapsed');
    expect(lapsed).toHaveLength(0);
    expect(scored.every((d) => d.affinity.riskLevel === 'unknown')).toBe(true);
  });
});
