import { describe, expect, it } from 'vitest';
import {
  APPROVAL_REQUIRED,
  STALE_REFUSAL,
  errorText,
  fail,
  isApproved,
  isoDate,
  money,
  sameValue,
  staleRefusal,
  text,
} from './shared';

const from = (values: Record<string, unknown>) => ({ __from: { read: 'ok', values } });

describe('isApproved', () => {
  it('is true only for the approve-path flag', () => {
    expect(isApproved({ executeImmediately: true })).toBe(true);
    expect(isApproved({ executeImmediately: 'true' })).toBe(false);
    expect(isApproved({})).toBe(false);
  });
});

describe('staleRefusal', () => {
  const columns = { status: 'status', name: 'name' };

  it('passes when every staged value still matches the live row', () => {
    expect(staleRefusal(from({ status: 'active' }), { status: 'active' }, columns)).toBeNull();
  });

  it('refuses when a staged value moved', () => {
    expect(staleRefusal(from({ status: 'active' }), { status: 'paused' }, columns)).toBe(
      STALE_REFUSAL,
    );
  });

  it('fails closed on a key with no column or a column missing from the row', () => {
    expect(staleRefusal(from({ budget: 5 }), { budget: 5 }, columns)).toBe(STALE_REFUSAL);
    expect(staleRefusal(from({ name: 'A' }), { status: 'active' }, columns)).toBe(STALE_REFUSAL);
  });

  it('skips the check when Phil could not read the value or sent none', () => {
    expect(staleRefusal({ __from: { read: 'failed' } }, {}, columns)).toBeNull();
    expect(staleRefusal({}, {}, columns)).toBeNull();
    expect(staleRefusal({ __from: { read: 'ok', values: {} } }, {}, columns)).toBeNull();
  });
});

describe('sameValue', () => {
  it('compares numbers by value even when the column comes back as text', () => {
    expect(sameValue(12000, '12000')).toBe(true);
    expect(sameValue(12000, 12000.5)).toBe(false);
  });

  it('treats null and missing as the same blank', () => {
    expect(sameValue(null, undefined)).toBe(true);
    expect(sameValue(null, '')).toBe(false);
  });
});

describe('money and isoDate', () => {
  it('rounds money to cents and refuses negatives and non-numbers', () => {
    expect(money('12.345', 'amount')).toBe(12.35);
    expect(money(-1, 'amount')).toEqual({ refusal: 'The amount cannot be negative.' });
    expect(money('abc', 'amount')).toEqual({ refusal: 'The amount must be a number.' });
    expect(money('', 'amount')).toEqual({ refusal: 'The amount must be a number.' });
  });

  it('accepts a real calendar date and refuses an impossible one', () => {
    expect(isoDate(' 2026-01-15 ', 'start date')).toBe('2026-01-15');
    expect(isoDate('2026-02-30', 'start date')).toEqual({
      refusal: 'That start date does not exist.',
    });
    expect(isoDate('01/15/2026', 'start date')).toEqual({
      refusal: 'The start date must be written as YYYY-MM-DD.',
    });
  });
});

describe('small helpers', () => {
  it('reads trimmed text, builds a refusal and reads error messages', () => {
    expect(text({ name: '  Tutoring ' }, 'name')).toBe('Tutoring');
    expect(text({ name: 3 }, 'name')).toBe('');
    expect(fail(APPROVAL_REQUIRED)).toEqual({
      success: false,
      data: null,
      message: APPROVAL_REQUIRED,
    });
    expect(errorText(new Error('boom'), 'x')).toBe('boom');
    expect(errorText({ message: 'denied' }, 'x')).toBe('denied');
    expect(errorText(null, 'fallback')).toBe('fallback');
  });
});
