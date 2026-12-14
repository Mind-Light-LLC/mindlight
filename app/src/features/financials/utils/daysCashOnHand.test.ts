import { describe, expect, it } from 'vitest';
import { bandFor, daysCashIsTrustworthy, deriveDaysCashOnHand } from './daysCashOnHand';

/**
 * The LA Regional Food Bank's audited FY2023 figures, used as the fixture
 * because they are the case that motivated this module and they are public.
 */
const LARFB = {
  cashAndEquivalents: 48_782_916,
  donorRestrictedCash: 3_554_810,
  totalExpenses: 255_367_850,
  nonCashExpenses: 196_833_924, // donated food distributed
};

describe('deriveDaysCashOnHand', () => {
  it('reports 282 days for LARFB, not the 65 that total expenses would give', () => {
    const result = deriveDaysCashOnHand(LARFB);
    expect(result.days).toBe(282);

    // The number this module exists to prevent. Dividing by TOTAL expense
    // counts $196.8M of donated food that never cost a cent of cash, and turns
    // a healthy reserve into what reads as a ten-week emergency.
    const naive = deriveDaysCashOnHand({ ...LARFB, nonCashExpenses: 0 });
    expect(naive.days).toBe(65);
  });

  it('subtracts donor-restricted cash from what is available to operate', () => {
    const result = deriveDaysCashOnHand(LARFB);
    expect(result.availableToOperate).toBe(45_228_106);
    expect(result.cashOperatingExpense).toBe(58_533_926);
  });

  it('reports the non-cash share, which is the reason the two answers differ', () => {
    expect(deriveDaysCashOnHand(LARFB).nonCashShare).toBeCloseTo(0.7708, 4);
  });

  it('treats zero non-cash as a real value, not a missing one', () => {
    // A small organization with no in-kind: total expense IS cash expense, and
    // the answer must not be withheld just because the figure is zero.
    const result = deriveDaysCashOnHand({
      cashAndEquivalents: 250_000,
      totalExpenses: 1_000_000,
      nonCashExpenses: 0,
    });
    expect(result.days).toBe(91);
    expect(result.nonCashShare).toBe(0);
  });

  it('returns null rather than Infinity when there is no expense history', () => {
    const result = deriveDaysCashOnHand({ cashAndEquivalents: 500_000, totalExpenses: 0 });
    expect(result.days).toBeNull();
    expect(result.band).toBe('unknown');
  });

  it('floors at zero when restricted cash exceeds the balance', () => {
    // Two figures from different sources. Report nothing available rather than
    // a negative reserve, which would render as a nonsense negative day count.
    const result = deriveDaysCashOnHand({
      cashAndEquivalents: 100_000,
      donorRestrictedCash: 150_000,
      totalExpenses: 365_000,
    });
    expect(result.availableToOperate).toBe(0);
    expect(result.days).toBe(0);
  });

  it('never lets non-cash exceed total and flip the denominator negative', () => {
    const result = deriveDaysCashOnHand({
      cashAndEquivalents: 100_000,
      totalExpenses: 50_000,
      nonCashExpenses: 900_000,
    });
    expect(result.cashOperatingExpense).toBe(0);
    expect(result.days).toBeNull();
  });

  it('scales a part-year expense figure to a daily rate', () => {
    const quarter = deriveDaysCashOnHand({
      cashAndEquivalents: 100_000,
      totalExpenses: 100_000,
      periodDays: 90,
    });
    expect(Math.round(quarter.dailyBurn)).toBe(1111);
    expect(quarter.days).toBe(90);
  });
});

describe('bandFor', () => {
  it('maps to the sector reserve bands', () => {
    expect(bandFor(304)).toBe('healthy');
    expect(bandFor(180)).toBe('healthy');
    expect(bandFor(120)).toBe('watch');
    expect(bandFor(70)).toBe('critical');
    expect(bandFor(null)).toBe('unknown');
  });
});

describe('daysCashIsTrustworthy', () => {
  it('withholds the figure when in-kind revenue has no matching expense', () => {
    // The half-picture case: revenue booked, expense not. The denominator would
    // silently include goods that cost no cash, which is the 65-day answer.
    const verdict = daysCashIsTrustworthy({
      hasExpenseHistory: true,
      nonCashRevenue: 195_290_761,
      nonCashExpenses: 0,
    });
    expect(verdict.trustworthy).toBe(false);
    expect(verdict.reason).toMatch(/in-kind expense/i);
  });

  it('trusts the figure once both sides are recorded', () => {
    expect(
      daysCashIsTrustworthy({
        hasExpenseHistory: true,
        nonCashRevenue: 195_290_761,
        nonCashExpenses: 196_833_924,
      }).trustworthy,
    ).toBe(true);
  });

  it('trusts an organization with no in-kind at all', () => {
    expect(
      daysCashIsTrustworthy({ hasExpenseHistory: true, nonCashRevenue: 0, nonCashExpenses: 0 })
        .trustworthy,
    ).toBe(true);
  });

  it('withholds when there is no expense history', () => {
    const verdict = daysCashIsTrustworthy({
      hasExpenseHistory: false,
      nonCashRevenue: 0,
      nonCashExpenses: 0,
    });
    expect(verdict.trustworthy).toBe(false);
    expect(verdict.reason).toMatch(/connect your books/i);
  });
});
