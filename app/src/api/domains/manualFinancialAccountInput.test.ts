import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  normalizeManualAccountInput,
  validateManualAccountIdentity,
} from './manualFinancialAccountInput';

const input = {
  name: ' Operating cash ',
  institutionName: ' Community bank ',
  accountType: 'checking' as const,
  balance: 123.45,
  currency: 'usd',
  asOf: '2026-09-09',
};

describe('manual cash input', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-10T12:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('records explicit currency/date and trims names', () => {
    expect(normalizeManualAccountInput(input)).toEqual({
      name: 'Operating cash',
      institution_name: 'Community bank',
      account_type: 'checking',
      balance: 123.45,
      currency: 'USD',
      as_of: '2026-09-09T00:00:00.000Z',
    });
  });
  it.each([0, -123.45, 0.29, 999999999999.99])('preserves the recorded balance %s', (balance) => {
    expect(normalizeManualAccountInput({ ...input, balance }).balance).toBe(balance);
  });
  it('keeps an absent institution optional', () => {
    expect(
      normalizeManualAccountInput({ ...input, institutionName: ' ' }).institution_name,
    ).toBeNull();
  });
  it.each([
    ['name', '', /name/i],
    ['currency', '', /currency/i],
    ['currency', 'US', /currency/i],
    ['asOf', '', /date/i],
    ['asOf', '2026-02-30', /date/i],
    ['asOf', '2026-09-11', /future/i],
    ['balance', Number.NaN, /balance/i],
    ['balance', Number.POSITIVE_INFINITY, /balance/i],
    ['balance', 1.001, /whole cents/i],
    ['balance', 1000000000000, /range/i],
    ['accountType', 'credit', /cash account type/i],
  ])('rejects invalid %s: %s', (key, value, message) => {
    expect(() => normalizeManualAccountInput({ ...input, [key]: value })).toThrow(message);
  });
  it('does not invent a missing currency or date', () => {
    expect(() =>
      normalizeManualAccountInput({ ...input, currency: undefined as unknown as string }),
    ).toThrow(/currency/i);
    expect(() =>
      normalizeManualAccountInput({ ...input, asOf: null as unknown as string }),
    ).toThrow(/date/i);
  });
  it('requires the organization and a stable canonical UUID', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(() => validateManualAccountIdentity('np-1', id)).not.toThrow();
    expect(() => validateManualAccountIdentity('', id)).toThrow(/organization/i);
    expect(() => validateManualAccountIdentity('np-1', 'not-an-id')).toThrow(/identifier/i);
    expect(() => validateManualAccountIdentity('np-1', id, '')).toThrow(/revision/i);
    expect(() => validateManualAccountIdentity('np-1', id, '2026-09-09T10:00:00Z')).not.toThrow();
  });
});
