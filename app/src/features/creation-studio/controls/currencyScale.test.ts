import { describe, expect, it } from 'vitest';
import { deriveFinancialScale } from './currencyScale';

describe('deriveFinancialScale', () => {
  it('derives snap points from donations, budgets, and grants', () => {
    const scale = deriveFinancialScale({
      donationTotal: 42000,
      maxProgramBudget: 18000,
      grantAmounts: [60000, 15000],
    });
    expect(scale.derived).toBe(true);
    // Largest signal is 60000 -> niceCeil -> 100000.
    expect(scale.max).toBe(100000);
    expect(scale.snapPoints[0]).toBe(0);
    expect(scale.snapPoints[scale.snapPoints.length - 1]).toBe(scale.max);
    // Ascending, unique, integer.
    const sorted = [...scale.snapPoints].sort((a, b) => a - b);
    expect(scale.snapPoints).toEqual(sorted);
    expect(new Set(scale.snapPoints).size).toBe(scale.snapPoints.length);
    scale.snapPoints.forEach((p) => expect(Number.isInteger(p)).toBe(true));
  });

  it('returns the default scale with derived:false when there is no real data', () => {
    const scale = deriveFinancialScale({});
    expect(scale.derived).toBe(false);
    expect(scale.max).toBe(100000);
    expect(scale.snapPoints[0]).toBe(0);
    expect(scale.snapPoints).toContain(100000);
  });

  it('treats zero and negative signals as no data', () => {
    const scale = deriveFinancialScale({
      donationTotal: 0,
      maxProgramBudget: -100,
      grantAmounts: [0],
    });
    expect(scale.derived).toBe(false);
  });

  it('handles a degenerate single-value input', () => {
    const scale = deriveFinancialScale({ grantAmounts: [5000] });
    expect(scale.derived).toBe(true);
    expect(scale.max).toBe(5000);
    expect(scale.snapPoints[0]).toBe(0);
    expect(scale.snapPoints[scale.snapPoints.length - 1]).toBe(5000);
  });
});
