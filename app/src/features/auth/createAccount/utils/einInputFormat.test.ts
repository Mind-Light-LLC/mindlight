import { describe, expect, it } from 'vitest';
import { einDigitsOnly, formatEinForInput } from './einInputFormat';

describe('einInputFormat', () => {
  it('strips non-digits and caps at 9', () => {
    expect(einDigitsOnly('12-3456789')).toBe('123456789');
    expect(einDigitsOnly('12-34567890')).toBe('123456789');
  });

  it('formats as XX-XXXXXXX', () => {
    expect(formatEinForInput('')).toBe('');
    expect(formatEinForInput('1')).toBe('1');
    expect(formatEinForInput('12')).toBe('12');
    expect(formatEinForInput('123')).toBe('12-3');
    expect(formatEinForInput('123456789')).toBe('12-3456789');
  });
});
