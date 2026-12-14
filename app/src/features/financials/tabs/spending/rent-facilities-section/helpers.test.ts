import { describe, expect, it } from 'vitest';
import {
  categoryConfig,
  defaultFrequencyForCategory,
  frequencyLabel,
  OVERHEAD_CATEGORIES,
} from './helpers';

describe('overhead helpers', () => {
  it('includes payroll among workplace categories', () => {
    expect(OVERHEAD_CATEGORIES.some((c) => c.id === 'payroll')).toBe(true);
  });

  it('defaults payroll schedule to biweekly', () => {
    expect(defaultFrequencyForCategory('payroll')).toBe('biweekly');
    expect(defaultFrequencyForCategory('rent')).toBe('monthly');
  });

  it('labels known frequency and category', () => {
    expect(frequencyLabel('biweekly')).toMatch(/two weeks/i);
    expect(categoryConfig('payroll').label).toBe('Payroll');
  });
});
