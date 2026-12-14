import { describe, expect, it } from 'vitest';
import {
  deriveOneTimeGifts,
  deriveSustainers,
  intervalMonths,
  missedAfterDays,
  oneTimeGiftTotals,
  sustainerTotals,
} from './recurringModel';

const TODAY = '2026-08-05';

const gift = (over: Record<string, unknown> = {}) => ({
  is_recurring: true,
  recurring_interval: 'month',
  amount: 25,
  donor_name: 'Ada Lovelace',
  donor_email: 'ada@example.org',
  received_date: '2026-07-21',
  created_at: '2026-07-21T10:00:00Z',
  ...over,
});

describe('deriveSustainers', () => {
  it('ignores one-time gifts and unusable rows', () => {
    const rows = [
      gift({ is_recurring: false }),
      gift({ amount: 'not a number', received_date: null, created_at: null }),
      null,
      'nonsense',
      gift(),
    ];
    const sustainers = deriveSustainers(rows, TODAY);
    expect(sustainers).toHaveLength(1);
    expect(sustainers[0].name).toBe('Ada Lovelace');
  });

  it('groups by donor, never by series, since no series id is ever populated', () => {
    const rows = [
      gift({ received_date: '2026-06-21', recurring_series_id: null }),
      gift({ received_date: '2026-07-21', recurring_series_id: null }),
      gift({ donor_email: 'grace@example.org', donor_name: 'Grace Hopper' }),
    ];
    const sustainers = deriveSustainers(rows, TODAY);
    expect(sustainers).toHaveLength(2);
    expect(sustainers.find((s) => s.key === 'ada@example.org')?.giftCount).toBe(2);
  });

  it('falls back to the name when a gift carries no email', () => {
    const sustainers = deriveSustainers([gift({ donor_email: '' })], TODAY);
    expect(sustainers[0].key).toBe('ada lovelace');
    expect(sustainers[0].name).toBe('Ada Lovelace');
  });

  it('counts distinct calendar months, not gifts', () => {
    const rows = [
      gift({ received_date: '2026-06-01' }),
      gift({ received_date: '2026-06-20' }),
      gift({ received_date: '2026-07-21' }),
    ];
    expect(deriveSustainers(rows, TODAY)[0].monthsGiven).toBe(2);
    expect(deriveSustainers(rows, TODAY)[0].giftCount).toBe(3);
  });

  it('reports the latest gift amount, and totals every gift', () => {
    const rows = [
      gift({ received_date: '2026-06-21', amount: 25 }),
      gift({ received_date: '2026-07-21', amount: 40 }),
    ];
    const [ada] = deriveSustainers(rows, TODAY);
    expect(ada.latestAmount).toBe(40);
    expect(ada.totalGiven).toBe(65);
    expect(ada.lastGift).toBe('2026-07-21');
  });

  it('expects the next gift one month after the last one', () => {
    const [ada] = deriveSustainers([gift({ received_date: '2026-07-21' })], TODAY);
    expect(ada.expectedNext).toBe('2026-08-21');
    expect(ada.daysSinceLastGift).toBe(15);
    expect(ada.missed).toBe(false);
  });

  it('flags a sustainer as missed once 45 days pass with nothing recorded', () => {
    const [ada] = deriveSustainers([gift({ received_date: '2026-06-01' })], TODAY);
    expect(ada.daysSinceLastGift).toBe(65);
    expect(ada.missed).toBe(true);
  });

  it('prefers received_date but falls back to created_at', () => {
    const [ada] = deriveSustainers(
      [gift({ received_date: null, created_at: '2026-07-01T12:00:00Z' })],
      TODAY,
    );
    expect(ada.lastGift).toBe('2026-07-01');
  });

  it('surfaces missed sustainers first, then the most recent givers', () => {
    const rows = [
      gift({ donor_email: 'a@example.org', received_date: '2026-08-01' }),
      gift({ donor_email: 'b@example.org', received_date: '2026-07-20' }),
      gift({ donor_email: 'c@example.org', received_date: '2026-02-01' }),
    ];
    expect(deriveSustainers(rows, TODAY).map((s) => s.key)).toEqual([
      'c@example.org',
      'a@example.org',
      'b@example.org',
    ]);
  });
});

describe('sustainerTotals', () => {
  it('estimates next month from sustainers still on cadence only', () => {
    const rows = [
      gift({ donor_email: 'a@example.org', received_date: '2026-08-01', amount: 25 }),
      gift({ donor_email: 'b@example.org', received_date: '2026-07-20', amount: 50 }),
      gift({ donor_email: 'c@example.org', received_date: '2026-02-01', amount: 100 }),
    ];
    expect(sustainerTotals(deriveSustainers(rows, TODAY))).toEqual({
      onCadence: 2,
      missed: 1,
      estimatedMonthly: 75,
    });
  });

  it('reports zeroes rather than failing on an empty org', () => {
    expect(sustainerTotals([])).toEqual({ onCadence: 0, missed: 0, estimatedMonthly: 0 });
  });
});

describe('a cadence that is not monthly', () => {
  it('widens the past-due window with the cadence', () => {
    expect(missedAfterDays(1)).toBe(45);
    expect(missedAfterDays(3)).toBe(105);
    expect(missedAfterDays(12)).toBe(375);
  });

  it('normalises recurring_interval to whole months, falling back to monthly', () => {
    expect(intervalMonths('month')).toBe(1);
    expect(intervalMonths('QUARTERLY')).toBe(3);
    expect(intervalMonths('year')).toBe(12);
    // Every live row reads 'month'; an unrecognised value must not blow up.
    expect(intervalMonths('fortnightly')).toBe(1);
  });

  it('expects an annual giver a year out, not a month out', () => {
    // The bug this prevents: assuming monthly for every recurring gift, which
    // reports an annual donor as past due eleven months of every year.
    const [ada] = deriveSustainers(
      [gift({ recurring_interval: 'year', received_date: '2026-07-21' })],
      TODAY,
    );
    expect(ada.intervalMonths).toBe(12);
    expect(ada.expectedNext).toBe('2027-07-21');
    expect(ada.missed).toBe(false);
  });

  it('keeps a quarterly giver out of the next-month estimate', () => {
    const rows = [
      gift({ donor_email: 'a@example.org', received_date: '2026-08-01', amount: 25 }),
      gift({
        donor_email: 'b@example.org',
        received_date: '2026-07-20',
        amount: 300,
        recurring_interval: 'quarter',
      }),
    ];
    const totals = sustainerTotals(deriveSustainers(rows, TODAY));
    expect(totals.onCadence).toBe(2);
    expect(totals.estimatedMonthly).toBe(25);
  });
});

describe('deriveOneTimeGifts', () => {
  it('extracts one-time gifts most recent first and excludes recurring rows', () => {
    const rows = [
      gift({ is_recurring: true, amount: 50, received_date: '2026-08-01' }),
      gift({
        is_recurring: false,
        amount: 250,
        donor_name: 'Grace Hopper',
        received_date: '2026-06-15',
      }),
      gift({
        is_recurring: false,
        amount: 1000,
        donor_name: 'Katherine Johnson',
        received_date: '2026-07-10',
        campaign: 'Fall Dinner',
      }),
    ];
    const oneTime = deriveOneTimeGifts(rows);
    expect(oneTime).toHaveLength(2);
    expect(oneTime.map((g) => g.donorName)).toEqual(['Katherine Johnson', 'Grace Hopper']);
    expect(oneTime[0].campaign).toBe('Fall Dinner');
    expect(oneTimeGiftTotals(oneTime)).toEqual({ count: 2, totalAmount: 1250 });
  });
});
