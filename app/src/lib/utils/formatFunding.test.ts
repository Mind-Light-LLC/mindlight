import { describe, it, expect } from 'vitest';
import { formatFundingAmount } from './formatFunding';

// ═══════════════════════════════════════════════════════════════════════════
// FORMAT FUNDING AMOUNT — UNIT TESTS
// ═══════════════════════════════════════════════════════════════════════════

describe('formatFundingAmount', () => {
  // ── Billions ──
  describe('billions', () => {
    it('formats exact billions', () => {
      expect(formatFundingAmount(1_000_000_000)).toBe('$1B');
      expect(formatFundingAmount(2_000_000_000)).toBe('$2B');
    });

    it('formats fractional billions', () => {
      expect(formatFundingAmount(1_500_000_000)).toBe('$1.5B');
      expect(formatFundingAmount(2_300_000_000)).toBe('$2.3B');
    });

    it('drops trailing .0', () => {
      expect(formatFundingAmount(10_000_000_000)).toBe('$10B');
    });
  });

  // ── Millions ──
  describe('millions', () => {
    it('formats exact millions', () => {
      expect(formatFundingAmount(1_000_000)).toBe('$1M');
      expect(formatFundingAmount(5_000_000)).toBe('$5M');
      expect(formatFundingAmount(10_000_000)).toBe('$10M');
    });

    it('formats fractional millions', () => {
      expect(formatFundingAmount(2_500_000)).toBe('$2.5M');
      expect(formatFundingAmount(1_200_000)).toBe('$1.2M');
    });

    it('handles boundary: 999,999,999 (just under 1B)', () => {
      expect(formatFundingAmount(999_999_999)).toBe('$1000M');
    });
  });

  // ── Thousands ──
  describe('thousands', () => {
    it('formats exact thousands', () => {
      expect(formatFundingAmount(500_000)).toBe('$500K');
      expect(formatFundingAmount(75_000)).toBe('$75K');
      expect(formatFundingAmount(1_000)).toBe('$1K');
    });

    it('formats fractional thousands', () => {
      expect(formatFundingAmount(1_200)).toBe('$1.2K');
      expect(formatFundingAmount(55_500)).toBe('$55.5K');
    });

    it('handles boundary: 999,999 (just under 1M)', () => {
      expect(formatFundingAmount(999_999)).toBe('$1000K');
    });
  });

  // ── Under 1K ──
  describe('under 1K', () => {
    it('formats amounts under 1000 as-is', () => {
      expect(formatFundingAmount(500)).toBe('$500');
      expect(formatFundingAmount(99)).toBe('$99');
      expect(formatFundingAmount(0)).toBe('$0');
    });
  });

  // ── Edge Cases ──
  describe('edge cases', () => {
    it('returns "Variable" for null', () => {
      expect(formatFundingAmount(null)).toBe('Variable');
    });

    it('returns "Variable" for undefined', () => {
      expect(formatFundingAmount(undefined)).toBe('Variable');
    });

    it('returns "Variable" for NaN', () => {
      expect(formatFundingAmount(NaN)).toBe('Variable');
    });

    it('returns "Variable" for non-numeric strings', () => {
      expect(formatFundingAmount('abc')).toBe('Variable');
    });

    it('handles string numbers correctly', () => {
      expect(formatFundingAmount('50000')).toBe('$50K');
      expect(formatFundingAmount('1000000')).toBe('$1M');
    });
  });
});
