import { describe, it, expect } from 'vitest';
import { awardedAmountOf } from './grantAwardedAmount';

describe('awardedAmountOf', () => {
  it('uses an explicit numeric amount_awarded when present (application rows)', () => {
    expect(
      awardedAmountOf({ amount_awarded: 5000, amount_requested: 10000, status: 'awarded' }),
    ).toBe(5000);
  });

  it('parses a numeric string amount_awarded', () => {
    expect(awardedAmountOf({ amount_awarded: '10000', status: 'awarded' })).toBe(10000);
  });

  it('keeps an explicit zero, even on an awarded row', () => {
    expect(awardedAmountOf({ amount_awarded: 0, amount_requested: 20000, status: 'awarded' })).toBe(
      0,
    );
  });

  it('falls back to amount_requested for an awarded nonprofit_grants row (no amount_awarded column)', () => {
    expect(awardedAmountOf({ amount_requested: 40000, status: 'awarded' })).toBe(40000);
    expect(awardedAmountOf({ amount_requested: '40000', status: 'awarded' })).toBe(40000);
  });

  it('treats a null amount_awarded as absent', () => {
    expect(
      awardedAmountOf({ amount_awarded: null, amount_requested: 15000, status: 'awarded' }),
    ).toBe(15000);
  });

  it('gives no awarded amount to a grant in any other status', () => {
    for (const status of [
      'submitted',
      'pending',
      'drafting',
      'researching',
      'declined',
      'rejected',
    ]) {
      expect(awardedAmountOf({ amount_requested: 20000, status })).toBe(0);
    }
    expect(awardedAmountOf({ amount_requested: 20000 })).toBe(0);
  });

  it('returns 0 for unparseable cells and missing rows', () => {
    expect(
      awardedAmountOf({ amount_awarded: 'lots', amount_requested: 'n/a', status: 'awarded' }),
    ).toBe(0);
    expect(awardedAmountOf({ amount_requested: Number.NaN, status: 'awarded' })).toBe(0);
    expect(awardedAmountOf(null)).toBe(0);
    expect(awardedAmountOf(undefined)).toBe(0);
  });
});
