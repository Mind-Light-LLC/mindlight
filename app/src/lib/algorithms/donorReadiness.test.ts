import { describe, it, expect } from 'vitest';
import {
  computeOrgCadenceDays,
  computeReadiness,
  daysSince,
  type ReadinessDonor,
} from './donorReadiness';

// ─── HELPERS ───────────────────────────────────────────────────────────
const DAY = 1000 * 60 * 60 * 24;
/**
 * One pinned clock for the whole file. Every `daysAgo` call is anchored to
 * the same instant so two calls in one fixture can never straddle a
 * millisecond. On 2026-09-27 the production land was refused once by
 * "guards nulls and zero/negative spans" (expected 60, got 30): the zero-span
 * donor read Date.now() twice, got a 1 ms span, and that near-zero interval
 * entered the median. The anchor is a fixed date, not the real clock, and it
 * is passed to the algorithm under test, so the calendar can never move a
 * fixture across a threshold.
 */
const NOW = new Date('2026-06-15T12:00:00.000Z');
/** ISO string for a date `n` days before NOW. */
const daysAgo = (n: number): string => new Date(NOW.getTime() - n * DAY).toISOString();

describe('daysSince', () => {
  it('returns a large sentinel for null/invalid dates', () => {
    expect(daysSince(null, NOW)).toBe(9999);
    expect(daysSince(undefined, NOW)).toBe(9999);
    expect(daysSince('not-a-date', NOW)).toBe(9999);
  });

  it('counts whole days elapsed', () => {
    expect(daysSince(daysAgo(10), NOW)).toBe(10);
    expect(daysSince(daysAgo(0), NOW)).toBe(0);
  });
});

describe('computeOrgCadenceDays', () => {
  it('falls back to 90 when there are no donors', () => {
    expect(computeOrgCadenceDays([])).toBe(90);
    expect(computeOrgCadenceDays(null)).toBe(90);
    expect(computeOrgCadenceDays(undefined)).toBe(90);
  });

  it('falls back to 90 when no donor has >= 2 gifts', () => {
    const donors: ReadinessDonor[] = [
      { giftCount: 1, firstGift: daysAgo(30), lastGift: daysAgo(30) },
      { giftCount: 0, firstGift: null, lastGift: null },
    ];
    expect(computeOrgCadenceDays(donors)).toBe(90);
  });

  it('computes the median inter-gift interval across qualifying donors', () => {
    // Donor A: 2 gifts, 100-day span -> interval 100
    // Donor B: 3 gifts, 100-day span -> interval 50
    // Donor C: 5 gifts, 120-day span -> interval 30
    // sorted intervals: [30, 50, 100] -> median 50
    const donors: ReadinessDonor[] = [
      { giftCount: 2, firstGift: daysAgo(100), lastGift: daysAgo(0) },
      { giftCount: 3, firstGift: daysAgo(100), lastGift: daysAgo(0) },
      { giftCount: 5, firstGift: daysAgo(120), lastGift: daysAgo(0) },
    ];
    expect(computeOrgCadenceDays(donors)).toBe(50);
  });

  it('averages the two middle intervals for an even count', () => {
    // intervals: 20, 40 -> median (20+40)/2 = 30
    const donors: ReadinessDonor[] = [
      { giftCount: 6, firstGift: daysAgo(100), lastGift: daysAgo(0) }, // 100/5 = 20
      { giftCount: 3, firstGift: daysAgo(80), lastGift: daysAgo(0) }, // 80/2 = 40
    ];
    expect(computeOrgCadenceDays(donors)).toBe(30);
  });

  it('guards nulls and zero/negative spans', () => {
    const donors: ReadinessDonor[] = [
      { giftCount: 2, firstGift: null, lastGift: daysAgo(0) }, // skipped
      { giftCount: 2, firstGift: daysAgo(0), lastGift: daysAgo(0) }, // zero span, skipped
      { giftCount: 2, firstGift: daysAgo(60), lastGift: daysAgo(0) }, // interval 60
    ];
    expect(computeOrgCadenceDays(donors)).toBe(60);
  });
});

describe('computeReadiness: second_gift', () => {
  const opts = { orgCadenceDays: 60, now: NOW };

  it('fires for a single recent gift within 90 days', () => {
    const donor: ReadinessDonor = { giftCount: 1, lastGift: daysAgo(20) };
    const flags = computeReadiness(donor, opts);
    const flag = flags.find((f) => f.kind === 'second_gift');
    expect(flag).toBeDefined();
    expect(flag?.priority).toBe(1);
    expect(flag?.reason).toContain('20 days ago');
  });

  it('does not fire when the only gift is older than 90 days', () => {
    const donor: ReadinessDonor = { giftCount: 1, lastGift: daysAgo(120) };
    const flags = computeReadiness(donor, opts);
    expect(flags.some((f) => f.kind === 'second_gift')).toBe(false);
  });

  it('does not fire for repeat donors', () => {
    const donor: ReadinessDonor = { giftCount: 2, lastGift: daysAgo(10) };
    const flags = computeReadiness(donor, opts);
    expect(flags.some((f) => f.kind === 'second_gift')).toBe(false);
  });
});

describe('computeReadiness: lapse_risk', () => {
  const opts = { orgCadenceDays: 60, now: NOW }; // threshold = 90 days

  it('fires when a repeat donor is past 1.5x cadence but within 400 days', () => {
    const donor: ReadinessDonor = { giftCount: 3, lastGift: daysAgo(120) };
    const flags = computeReadiness(donor, opts);
    const flag = flags.find((f) => f.kind === 'lapse_risk');
    expect(flag).toBeDefined();
    expect(flag?.priority).toBe(2);
    expect(flag?.reason).toContain('120 days');
    expect(flag?.reason).toContain('~60-day cadence');
  });

  it('does not fire when still within cadence window', () => {
    const donor: ReadinessDonor = { giftCount: 3, lastGift: daysAgo(70) };
    expect(computeReadiness(donor, opts).some((f) => f.kind === 'lapse_risk')).toBe(false);
  });

  it('does not fire past 400 days (already lapsed territory)', () => {
    const donor: ReadinessDonor = { giftCount: 3, lastGift: daysAgo(500) };
    expect(computeReadiness(donor, opts).some((f) => f.kind === 'lapse_risk')).toBe(false);
  });

  it('does not fire for a single-gift donor', () => {
    const donor: ReadinessDonor = { giftCount: 1, lastGift: daysAgo(120) };
    expect(computeReadiness(donor, opts).some((f) => f.kind === 'lapse_risk')).toBe(false);
  });
});

describe('computeReadiness: upgrade_ready', () => {
  const opts = { orgCadenceDays: 60, now: NOW };

  it('fires when a velocityLabel of Growing is passed', () => {
    const donor: ReadinessDonor = {
      giftCount: 2,
      lastGift: daysAgo(10),
      velocityLabel: 'Growing',
    };
    const flag = computeReadiness(donor, opts).find((f) => f.kind === 'upgrade_ready');
    expect(flag).toBeDefined();
    expect(flag?.priority).toBe(3);
  });

  it('fires when raw donations show the later half is larger', () => {
    const donor: ReadinessDonor = {
      giftCount: 4,
      lastGift: daysAgo(10),
      donations: [
        { amount: 10, created_at: daysAgo(100) },
        { amount: 10, created_at: daysAgo(80) },
        { amount: 50, created_at: daysAgo(40) },
        { amount: 60, created_at: daysAgo(10) },
      ],
    };
    expect(computeReadiness(donor, opts).some((f) => f.kind === 'upgrade_ready')).toBe(true);
  });

  it('does not fire when giving is flat or shrinking', () => {
    const donor: ReadinessDonor = {
      giftCount: 4,
      lastGift: daysAgo(10),
      donations: [
        { amount: 50, created_at: daysAgo(100) },
        { amount: 50, created_at: daysAgo(80) },
        { amount: 50, created_at: daysAgo(40) },
        { amount: 50, created_at: daysAgo(10) },
      ],
    };
    expect(computeReadiness(donor, opts).some((f) => f.kind === 'upgrade_ready')).toBe(false);
  });
});

describe('computeReadiness: recurring_eligible', () => {
  const opts = { orgCadenceDays: 60, now: NOW };

  it('fires for 3+ gifts with no recurring source', () => {
    const donor: ReadinessDonor = {
      giftCount: 3,
      lastGift: daysAgo(10),
      sources: ['one-time', 'campaign-a'],
    };
    const flag = computeReadiness(donor, opts).find((f) => f.kind === 'recurring_eligible');
    expect(flag).toBeDefined();
    expect(flag?.priority).toBe(4);
    expect(flag?.reason).toContain('3 one-time gifts');
  });

  it('does not fire when a recurring source is present', () => {
    const donor: ReadinessDonor = {
      giftCount: 4,
      lastGift: daysAgo(10),
      sources: ['recurring-monthly'],
    };
    expect(computeReadiness(donor, opts).some((f) => f.kind === 'recurring_eligible')).toBe(false);
  });

  it('does not fire with fewer than 3 gifts', () => {
    const donor: ReadinessDonor = {
      giftCount: 2,
      lastGift: daysAgo(10),
      sources: ['one-time'],
    };
    expect(computeReadiness(donor, opts).some((f) => f.kind === 'recurring_eligible')).toBe(false);
  });
});

describe('computeReadiness: general', () => {
  it('contains no prediction/propensity language in any reason', () => {
    const donor: ReadinessDonor = {
      giftCount: 3,
      firstGift: daysAgo(200),
      lastGift: daysAgo(120),
      sources: ['one-time'],
      velocityLabel: 'Growing',
    };
    const flags = computeReadiness(donor, { orgCadenceDays: 60, now: NOW });
    const banned = /predict|propensity|likelihood|forecast|will give/i;
    for (const f of flags) {
      expect(banned.test(f.reason)).toBe(false);
      expect(banned.test(f.label)).toBe(false);
    }
  });
});
