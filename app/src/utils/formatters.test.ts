import { describe, it, expect } from 'vitest';
import { formatEIN } from './formatters';

describe('formatEIN', () => {
  it('should format a 9-digit EIN string with dash', () => {
    expect(formatEIN('123456789')).toBe('12-3456789');
  });

  it('should format a numeric EIN', () => {
    expect(formatEIN(123456789)).toBe('12-3456789');
  });

  it('should strip non-digits before formatting', () => {
    expect(formatEIN('12-3456789')).toBe('12-3456789');
    expect(formatEIN('12 345 6789')).toBe('12-3456789');
  });

  it('should return empty string for null/undefined', () => {
    expect(formatEIN(null)).toBe('');
    expect(formatEIN(undefined)).toBe('');
    expect(formatEIN('')).toBe('');
  });

  it('should return the cleaned string if not 9 digits', () => {
    expect(formatEIN('12345')).toBe('12345');
    expect(formatEIN('1234567890')).toBe('1234567890');
  });

  it('should return original string for non-numeric input', () => {
    expect(formatEIN('abc')).toBe('abc');
  });
});
