import { describe, it, expect } from 'vitest';
import { computeAttention } from './donorAttentionSignals';

// Pinned clock: fixtures are measured from this instant, never from today.
const NOW = new Date('2026-06-15T12:00:00.000Z');
const daysAgo = (n: number): string => new Date(NOW.getTime() - n * 86400000).toISOString();

describe('computeAttention', () => {
  const recentGiver = {
    id: 'r',
    name: 'Recent',
    lastGift: daysAgo(4),
    giftCount: 3,
    totalGiven: 500,
  };
  const brandNew = {
    id: 'n',
    name: 'New',
    firstGift: daysAgo(10),
    lastGift: daysAgo(10),
    giftCount: 1,
    totalGiven: 50,
  };
  const lapsedByRiskHyphen = {
    id: 'h',
    name: 'RiskHyphen',
    lastGift: daysAgo(120),
    giftCount: 5,
    totalGiven: 4000,
    affinity: { riskLevel: 'at-risk' },
  };
  const lapsedByRiskUnderscore = {
    id: 'u',
    name: 'RiskUnderscore',
    lastGift: daysAgo(100),
    giftCount: 8,
    totalGiven: 9000,
    affinity: { riskLevel: 'at_risk' },
  };
  // Repeat donor, past 1.5x a 90-day cadence (135) but within 400 days: org-calibrated lapse.
  const lapsedByCadence = {
    id: 't',
    name: 'CadenceLapsed',
    lastGift: daysAgo(400),
    giftCount: 2,
    totalGiven: 200,
  };
  const longLapsed = {
    id: 'l',
    name: 'LongGone',
    lastGift: daysAgo(700),
    giftCount: 1,
    totalGiven: 100,
  };
  const noDate = { id: 'z', name: 'NoDate', lastGift: null, giftCount: 2, totalGiven: 300 };

  const donors = [
    recentGiver,
    brandNew,
    lapsedByRiskHyphen,
    lapsedByRiskUnderscore,
    lapsedByCadence,
    longLapsed,
    noDate,
  ];

  it('puts recent givers in thankYous, sorted by most recent first', () => {
    const { thankYous } = computeAttention(donors, 90, NOW);
    const ids = thankYous.map((d) => d.id);
    expect(ids).toContain('r');
    expect(ids).toContain('n');
    expect(ids).not.toContain('t');
    // recentGiver (4 days) should sort before brandNew (10 days)
    expect(ids.indexOf('r')).toBeLessThan(ids.indexOf('n'));
  });

  it('flags both at-risk spellings and the org-cadence window as lapsing', () => {
    const { lapsing } = computeAttention(donors, 90, NOW);
    const ids = lapsing.map((d) => d.id);
    expect(ids).toEqual(expect.arrayContaining(['h', 'u', 't']));
    // single-gift donor 700 days out is not a repeat-donor lapse and is not at-risk
    expect(ids).not.toContain('l');
  });

  it('sorts lapsing by lifetime giving, biggest relationships first', () => {
    const { lapsing } = computeAttention(donors, 90, NOW);
    const ids = lapsing.map((d) => d.id);
    // 9000 (u) > 4000 (h) > 200 (t)
    expect(ids.indexOf('u')).toBeLessThan(ids.indexOf('h'));
    expect(ids.indexOf('h')).toBeLessThan(ids.indexOf('t'));
  });

  it('welcomes only first-time donors within 45 days', () => {
    const { newDonors } = computeAttention(donors, 90, NOW);
    const ids = newDonors.map((d) => d.id);
    expect(ids).toEqual(['n']);
  });

  it('never throws on empty or null-date input', () => {
    expect(() => computeAttention([])).not.toThrow();
    expect(computeAttention([])).toEqual({ thankYous: [], lapsing: [], newDonors: [] });
    const { thankYous, lapsing } = computeAttention([noDate], 90, NOW);
    expect(thankYous).toEqual([]);
    expect(lapsing).toEqual([]);
  });

  it('never surfaces a contact with zero recorded gifts in any bucket', () => {
    // A CRM contact with no gift rows: no gift count, no dates, $0. The old
    // pipeline fabricated lastGift from the contact row's created_at, which
    // flooded thank-yous with "Gave $0 lifetime" rows. Even if a date leaks
    // through, zero recorded gifts must exclude the row from every bucket.
    const giftlessContact = {
      id: 'c',
      name: 'ImportedContact',
      lastGift: daysAgo(5),
      firstGift: daysAgo(5),
      giftCount: 0,
      totalGiven: 0,
      affinity: { riskLevel: 'at-risk' },
    };
    const { thankYous, lapsing, newDonors } = computeAttention([giftlessContact], 90, NOW);
    expect(thankYous).toEqual([]);
    expect(lapsing).toEqual([]);
    expect(newDonors).toEqual([]);
  });

  describe('org-calibrated lapsing', () => {
    // A repeat donor 120 days quiet. Whether they are "lapsing" depends on the org's cadence.
    const quietRepeat = {
      id: 'q',
      name: 'QuietRepeat',
      lastGift: daysAgo(120),
      giftCount: 4,
      totalGiven: 800,
    };

    it('surfaces a quiet repeat donor sooner for a fast-cadence org', () => {
      // cadence 30 -> threshold 45; 120 days is well past it.
      const { lapsing } = computeAttention([quietRepeat], 30, NOW);
      expect(lapsing.map((d) => d.id)).toContain('q');
    });

    it('holds the same donor back for a slow-cadence org', () => {
      // cadence 100 -> threshold 150; 120 days has not crossed it yet.
      const { lapsing } = computeAttention([quietRepeat], 100, NOW);
      expect(lapsing.map((d) => d.id)).not.toContain('q');
    });

    it('falls back to a 90-day cadence when none is passed', () => {
      // default cadence 90 -> threshold 135; 120 days has not crossed it.
      // `undefined` exercises the cadence default while the clock stays pinned.
      const { lapsing } = computeAttention([quietRepeat], undefined, NOW);
      expect(lapsing.map((d) => d.id)).not.toContain('q');
    });
  });

  describe('explainable readiness flags', () => {
    it('attaches a lapse_risk flag with a plain-English, cadence-aware reason', () => {
      const { lapsing } = computeAttention([lapsedByCadence], 60, NOW);
      const row = lapsing.find((d) => d.id === 't');
      expect(row?.readiness).toBeTruthy();
      expect(row?.readiness?.kind).toBe('lapse_risk');
      expect(row?.readiness?.label).toBe('Going quiet');
      expect(row?.readiness?.reason).toContain('400 days');
      expect(row?.readiness?.reason).toContain('~60-day cadence');
    });

    it('synthesizes a Going-quiet note for affinity-only at-risk donors', () => {
      // 120 days out with cadence 90 -> no lapse_risk flag; included via affinity.
      const { lapsing } = computeAttention([lapsedByRiskHyphen], 90, NOW);
      const row = lapsing.find((d) => d.id === 'h');
      expect(row?.readiness?.label).toBe('Going quiet');
      expect(row?.readiness?.reason).toContain('120 days');
    });

    it('surfaces a second-gift-window flag for a fresh first-time donor', () => {
      const { newDonors } = computeAttention([brandNew], 90, NOW);
      const row = newDonors.find((d) => d.id === 'n');
      expect(row?.readiness?.kind).toBe('second_gift');
      expect(row?.readiness?.reason).toContain('First gift');
    });

    it('never surfaces a lapse_risk flag on a thank-you row', () => {
      const { thankYous } = computeAttention([recentGiver], 90, NOW);
      const row = thankYous.find((d) => d.id === 'r');
      expect(row?.readiness?.kind).not.toBe('lapse_risk');
    });
  });
});
