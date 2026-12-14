import { describe, it, expect } from 'vitest';
import { computeOrgChromeStats, formatOrgChromeClauses } from './donorChromeStats';

// Pinned anchor. The stats never read the clock (cadence is a first-to-last
// span), so only the fixtures need a fixed instant to stay reproducible.
const NOW = new Date('2026-06-15T12:00:00.000Z');
const daysAgo = (n: number): string => new Date(NOW.getTime() - n * 86400000).toISOString();

describe('computeOrgChromeStats — honest header-chip stats', () => {
  it('counts donors, gifts, and distinct sources from the real base', () => {
    const stats = computeOrgChromeStats([
      {
        giftCount: 3,
        sources: ['stripe', 'mindlight'],
        firstGift: daysAgo(200),
        lastGift: daysAgo(20),
      },
      { giftCount: 1, sources: ['stripe'], firstGift: daysAgo(10), lastGift: daysAgo(10) },
      {
        giftCount: 2,
        sources: ['little_green_light'],
        firstGift: daysAgo(150),
        lastGift: daysAgo(30),
      },
    ]);
    expect(stats.donorCount).toBe(3);
    expect(stats.giftCount).toBe(6);
    // distinct: stripe, mindlight, little_green_light
    expect(stats.sourceCount).toBe(3);
  });

  it('reports a real cadence when the org has repeat giving', () => {
    const stats = computeOrgChromeStats([
      // 4 gifts spanning 300 days → interval 100 days
      { giftCount: 4, firstGift: daysAgo(300), lastGift: daysAgo(0), sources: ['stripe'] },
    ]);
    expect(stats.cadenceDays).not.toBeNull();
    expect(stats.cadenceDays).toBe(100);
  });

  it('DROPS cadence (null) when there is no repeat giving to compute it from', () => {
    // All single-gift donors → no interval is truthfully computable.
    const stats = computeOrgChromeStats([
      { giftCount: 1, firstGift: daysAgo(10), lastGift: daysAgo(10), sources: ['stripe'] },
      { giftCount: 1, firstGift: daysAgo(5), lastGift: daysAgo(5), sources: ['manual'] },
    ]);
    expect(stats.cadenceDays).toBeNull();
    // …and the formatted output must not invent a cadence clause.
    const clauses = formatOrgChromeClauses(stats);
    expect(clauses.some((c) => c.includes('cadence'))).toBe(false);
    expect(clauses).toContain('2 donors');
    expect(clauses).toContain('2 gifts');
  });

  it('empty base yields no clauses (chip renders nothing)', () => {
    const stats = computeOrgChromeStats([]);
    expect(stats).toEqual({ donorCount: 0, giftCount: 0, sourceCount: 0, cadenceDays: null });
    expect(formatOrgChromeClauses(stats)).toEqual([]);
  });

  it('singular vs plural clause labels are honest', () => {
    const clauses = formatOrgChromeClauses(
      computeOrgChromeStats([
        { giftCount: 1, sources: ['stripe'], firstGift: daysAgo(3), lastGift: daysAgo(3) },
      ]),
    );
    expect(clauses).toContain('1 donor');
    expect(clauses).toContain('1 gift');
    expect(clauses).toContain('1 source');
  });
});
