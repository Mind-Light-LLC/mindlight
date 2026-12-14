import { describe, expect, it } from 'vitest';
import { formatAllowanceTokens, readPhilUsage } from './index';

/**
 * The allowance arithmetic, shared by the billing meter and Phil's composer.
 * The rule these cases exist to hold is that a missing or nonsensical cap
 * returns null so the surface shows NOTHING, rather than defaulting to a number
 * that reads as fact. An invented allowance is worse than no allowance.
 */

const summary = (aiLimits: Record<string, unknown> | null) => ({ aiLimits });

describe('readPhilUsage', () => {
  it('returns null for a missing summary', () => {
    expect(readPhilUsage(null)).toBeNull();
  });

  it('returns null when the org exposes no cap', () => {
    expect(readPhilUsage(summary(null))).toBeNull();
    expect(readPhilUsage(summary({}))).toBeNull();
  });

  it('returns null for a zero or negative cap rather than dividing by it', () => {
    expect(readPhilUsage(summary({ phil_monthly_token_cap: 0 }))).toBeNull();
    expect(readPhilUsage(summary({ phil_monthly_token_cap: -100 }))).toBeNull();
  });

  it('returns null for a non-numeric cap', () => {
    expect(readPhilUsage(summary({ phil_monthly_token_cap: 'lots' }))).toBeNull();
  });

  it('computes remaining and fraction from a real cap', () => {
    const out = readPhilUsage(
      summary({ phil_monthly_token_cap: 1_000_000, phil_monthly_tokens_used: 250_000 }),
    );
    expect(out).toEqual({
      used: 250_000,
      cap: 1_000_000,
      requests: 0,
      remaining: 750_000,
      fraction: 0.25,
    });
  });

  it('floors an overage at zero remaining instead of reporting a negative', () => {
    const out = readPhilUsage(
      summary({ phil_monthly_token_cap: 100, phil_monthly_tokens_used: 250 }),
    );
    expect(out?.remaining).toBe(0);
    expect(out?.fraction).toBe(1);
  });

  it('treats a missing used count as zero spent, not as unknown', () => {
    const out = readPhilUsage(summary({ phil_monthly_token_cap: 500 }));
    expect(out?.used).toBe(0);
    expect(out?.remaining).toBe(500);
  });
});

describe('formatAllowanceTokens', () => {
  it('renders sub-thousand counts exactly', () => {
    expect(formatAllowanceTokens(940)).toBe('940');
  });

  it('renders thousands compactly', () => {
    expect(formatAllowanceTokens(820_000)).toBe('820K');
  });

  it('renders millions with one decimal below ten', () => {
    expect(formatAllowanceTokens(1_200_000)).toBe('1.2M');
  });

  it('drops the decimal at ten million and above', () => {
    expect(formatAllowanceTokens(12_000_000)).toBe('12M');
  });

  it('never renders a negative or NaN as a figure', () => {
    expect(formatAllowanceTokens(-5)).toBe('0');
    expect(formatAllowanceTokens(Number.NaN)).toBe('0');
  });
});
