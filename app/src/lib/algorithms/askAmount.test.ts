import { describe, it, expect } from 'vitest';
import { suggestAskAmount, roundToCleanAsk, deriveAskConfidence, type AskGift } from './askAmount';

/** Fixed clock so every expectation below is arithmetic, not a moving target. */
const NOW = new Date('2026-08-05T00:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

/** A gift `daysAgo` before NOW, for `amount` dollars. */
function gift(amount: number | string, daysAgo: number): AskGift {
  return { amount, date: new Date(NOW.getTime() - daysAgo * DAY).toISOString() };
}

const ask = (gifts: AskGift[]) => suggestAskAmount(gifts, { now: NOW });

describe('suggestAskAmount — when it refuses', () => {
  it('returns null for no history at all', () => {
    expect(suggestAskAmount([], { now: NOW })).toBeNull();
    expect(suggestAskAmount(null, { now: NOW })).toBeNull();
    expect(suggestAskAmount(undefined, { now: NOW })).toBeNull();
  });

  it('returns null for a single gift, because one point is not a pattern', () => {
    expect(ask([gift(500, 30)])).toBeNull();
  });

  it('returns null when every gift is undated, since none can be placed in time', () => {
    expect(
      ask([
        { amount: 250, date: null },
        { amount: 250, date: '' },
      ]),
    ).toBeNull();
  });

  it('returns null when only one gift survives parsing', () => {
    // A zero, a negative, a non-numeric and an unparseable date all drop out.
    const gifts: AskGift[] = [
      gift(300, 60),
      gift(0, 90),
      gift(-50, 120),
      { amount: 'not a number', date: new Date(NOW).toISOString() },
      { amount: 400, date: 'never' },
    ];
    expect(ask(gifts)).toBeNull();
  });
});

describe('suggestAskAmount — the number', () => {
  it('steps 25 percent above the largest recent gift for an established donor', () => {
    // Four gifts across two years, largest $500, current. 500 * 1.25 = 625.
    const result = ask([gift(200, 700), gift(300, 500), gift(500, 300), gift(250, 40)]);
    expect(result).not.toBeNull();
    expect(result?.amount).toBe(625);
  });

  it('steps only 5 percent for exactly two gifts, rounded to a sayable number', () => {
    // 500 * 1.05 = 525, already a clean $25 step.
    expect(ask([gift(400, 400), gift(500, 100)])?.amount).toBe(525);
  });

  it('steps 15 percent for three gifts', () => {
    // 1000 * 1.15 = 1150, rounds to the nearest $100.
    expect(ask([gift(800, 600), gift(900, 400), gift(1000, 120)])?.amount).toBe(1200);
  });

  it('holds a lapsed donor at 90 percent when the last gift is over a year old', () => {
    // Last gift 500 days ago: step 1.05, damping 0.9. 400 * 1.05 * 0.9 = 378 -> 375.
    expect(ask([gift(300, 900), gift(400, 500)])?.amount).toBe(375);
  });

  it('holds a long-lapsed donor at 75 percent and never above their proven level', () => {
    // Both gifts outside the two-year window, so the whole history anchors.
    // 1000 * 1.05 * 0.75 = 787.5 -> 800.
    const result = ask([gift(600, 1600), gift(1000, 1100)]);
    expect(result?.amount).toBe(800);
    expect(result?.amount).toBeLessThan(1000);
  });

  it('drops the upgrade step when the whole history is one short burst', () => {
    // Three gifts inside 40 days: a campaign, not a habit. Anchor stands at 250.
    const result = ask([gift(200, 40), gift(250, 25), gift(150, 10)]);
    expect(result?.amount).toBe(250);
    expect(result?.basis).toContain('one burst rather than a habit');
  });

  it('anchors on the last two years and says so when an older gift is larger', () => {
    const result = ask([gift(5000, 1900), gift(250, 300), gift(250, 60)]);
    // 250 * 1.05 = 262.5 -> 275 at the $25 step. Never 5000-derived.
    expect(result?.amount).toBe(275);
    expect(result?.basis).toContain('largest $5,000');
    expect(result?.basis).toContain('anchored on the 2 gifts from the last two years');
  });

  it('parses numeric-as-string amounts the way PostgREST hands them over', () => {
    expect(ask([gift('400.00', 400), gift('500.00', 100)])?.amount).toBe(525);
  });
});

describe('suggestAskAmount — the basis', () => {
  it('never returns an amount without a basis naming the evidence', () => {
    const result = ask([gift(200, 700), gift(300, 500), gift(500, 300), gift(250, 40)]);
    // 700 days between the first and last gift reads as 22 months, not "2 years":
    // the phrase is chosen so a human can check it against the record.
    expect(result?.basis).toBe('Based on 4 gifts over 22 months, largest $500, most recent $250.');
  });

  it('states how many gifts were left out for having no date', () => {
    const result = ask([gift(400, 400), gift(500, 100), { amount: 900, date: null }]);
    expect(result?.basis).toContain('1 gift with no recorded date');
    expect(result?.basis).toContain('was left out');
    // And the undated $900 never reaches the number.
    expect(result?.amount).toBe(525);
  });

  it('explains the damping when the donor has gone quiet', () => {
    const result = ask([gift(300, 900), gift(400, 500)]);
    expect(result?.basis).toContain('held at or below what they have already given');
  });
});

describe('suggestAskAmount — confidence is derived, not asserted', () => {
  it('is low for two gifts inside a single year', () => {
    expect(ask([gift(400, 200), gift(500, 100)])?.confidence).toBe('low');
  });

  it('is medium for three gifts across more than six months, still current', () => {
    expect(ask([gift(800, 600), gift(900, 400), gift(1000, 120)])?.confidence).toBe('medium');
  });

  it('is high for five gifts across two years with a current last gift', () => {
    const result = ask([
      gift(100, 800),
      gift(150, 600),
      gift(200, 400),
      gift(250, 200),
      gift(300, 30),
    ]);
    expect(result?.confidence).toBe('high');
  });

  it('falls back to low once a long history goes stale', () => {
    const result = ask([
      gift(100, 2000),
      gift(150, 1800),
      gift(200, 1600),
      gift(250, 1400),
      gift(300, 1200),
    ]);
    expect(result?.confidence).toBe('low');
  });
});

describe('deriveAskConfidence', () => {
  it('needs count, span and recency together for high', () => {
    expect(deriveAskConfidence(5, 730, 100)).toBe('high');
    expect(deriveAskConfidence(4, 730, 100)).toBe('medium');
    expect(deriveAskConfidence(5, 700, 100)).toBe('medium');
    expect(deriveAskConfidence(5, 730, 400)).toBe('medium');
    expect(deriveAskConfidence(2, 30, 10)).toBe('low');
  });
});

describe('roundToCleanAsk', () => {
  it('rounds to a figure a fundraiser would say out loud', () => {
    expect(roundToCleanAsk(52)).toBe(50);
    expect(roundToCleanAsk(263)).toBe(275);
    expect(roundToCleanAsk(1163)).toBe(1200);
    expect(roundToCleanAsk(12340)).toBe(12500);
  });

  it('never returns less than the ten dollar floor', () => {
    expect(roundToCleanAsk(0)).toBe(10);
    expect(roundToCleanAsk(3)).toBe(10);
  });
});
