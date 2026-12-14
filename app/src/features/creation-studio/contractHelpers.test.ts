import { describe, expect, it } from 'vitest';
import {
  asRecord,
  defineDraftContract,
  isoDateOrNull,
  nonNegativeNumber,
  oneOf,
  requireNonEmpty,
} from './contractHelpers';

describe('contractHelpers validators', () => {
  it('requireNonEmpty flags empty and whitespace strings', () => {
    expect(requireNonEmpty('name', 'Food Pantry')).toBeNull();
    expect(requireNonEmpty('name', '')).toEqual({ field: 'name', message: 'name is required.' });
    expect(requireNonEmpty('name', '   ')).not.toBeNull();
    expect(requireNonEmpty('name', 42)).not.toBeNull();
  });

  it('nonNegativeNumber accepts null and non-negative finite numbers, rejects negatives', () => {
    expect(nonNegativeNumber('budget', null)).toBeNull();
    expect(nonNegativeNumber('budget', undefined)).toBeNull();
    expect(nonNegativeNumber('budget', 0)).toBeNull();
    expect(nonNegativeNumber('budget', 12500)).toBeNull();
    expect(nonNegativeNumber('budget', -5)).not.toBeNull();
    expect(nonNegativeNumber('budget', Number.NaN)).not.toBeNull();
    expect(nonNegativeNumber('budget', '10')).not.toBeNull();
  });

  it('isoDateOrNull accepts null and ISO dates, rejects malformed dates', () => {
    expect(isoDateOrNull('start_date', null)).toBeNull();
    expect(isoDateOrNull('start_date', '2026-07-22')).toBeNull();
    expect(isoDateOrNull('start_date', '2026-07-22T10:00:00Z')).toBeNull();
    expect(isoDateOrNull('start_date', 'not-a-date')).not.toBeNull();
    expect(isoDateOrNull('start_date', '2026-13-40')).not.toBeNull();
  });

  it('oneOf accepts null / empty / a member, rejects a miss', () => {
    const allowed = ['food', 'health'] as const;
    expect(oneOf('category', null, allowed)).toBeNull();
    expect(oneOf('category', '', allowed)).toBeNull();
    expect(oneOf('category', 'food', allowed)).toBeNull();
    expect(oneOf('category', 'space-travel', allowed)).not.toBeNull();
  });

  it('asRecord narrows objects only', () => {
    expect(asRecord({ a: 1 })).toEqual({ a: 1 });
    expect(asRecord([1, 2])).toBeNull();
    expect(asRecord(null)).toBeNull();
    expect(asRecord('x')).toBeNull();
  });
});

interface TinyDraft {
  title: string;
  count: number | null;
}

describe('defineDraftContract', () => {
  const contract = defineDraftContract<TinyDraft>({
    recordType: 'program',
    empty: () => ({ title: '', count: null }),
    parse: (candidate) => ({
      title: typeof candidate.title === 'string' ? candidate.title : '',
      count: typeof candidate.count === 'number' ? candidate.count : null,
    }),
    check: (draft) => [
      requireNonEmpty('title', draft.title),
      nonNegativeNumber('count', draft.count),
    ],
  });

  it('exposes recordType and empty', () => {
    expect(contract.recordType).toBe('program');
    expect(contract.empty()).toEqual({ title: '', count: null });
  });

  it('accepts a valid candidate and returns the parsed draft', () => {
    const result = contract.validate({ title: 'Pantry', count: 3 });
    expect(result).toEqual({ ok: true, draft: { title: 'Pantry', count: 3 } });
  });

  it('collects issues for an invalid candidate', () => {
    const result = contract.validate({ title: '', count: -2 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((i) => i.field)).toEqual(['title', 'count']);
    }
  });

  it('rejects a non-object candidate', () => {
    const result = contract.validate(42);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0].field).toBe('draft');
  });
});
