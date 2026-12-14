import { describe, expect, it } from 'vitest';
import { draftCompletion, isAnswered } from './completion';

describe('isAnswered', () => {
  it('does not count what nobody supplied', () => {
    for (const value of [null, undefined, '', '   ', [], {}]) {
      expect(isAnswered(value)).toBe(false);
    }
  });

  it('counts a real answer', () => {
    for (const value of ['Pantry', 0, 42, ['a'], { a: 1 }, true]) {
      expect(isAnswered(value)).toBe(true);
    }
  });

  it('does not count an untouched checkbox', () => {
    // `false` is the default nobody chose. Counting it would open every sheet
    // already part-complete.
    expect(isAnswered(false)).toBe(false);
  });

  it('does not count NaN as a number somebody typed', () => {
    expect(isAnswered(Number.NaN)).toBe(false);
  });
});

describe('draftCompletion', () => {
  it('is empty for an untouched draft', () => {
    expect(draftCompletion([{ value: '' }, { value: null }])).toBe(0);
  });

  it('is full when everything is answered', () => {
    expect(draftCompletion([{ value: 'a' }, { value: 2 }])).toBe(1);
  });

  it('weights a required field double, so the rail cannot lie about the gate', () => {
    // One optional of two answered, the required one blank: a naive count would
    // say half done while the save is still blocked.
    expect(draftCompletion([{ value: '', required: true }, { value: 'a' }])).toBeCloseTo(1 / 3);
    expect(draftCompletion([{ value: 'x', required: true }, { value: '' }])).toBeCloseTo(2 / 3);
  });

  it('treats a record type with nothing to measure as complete, not as zero', () => {
    expect(draftCompletion([])).toBe(1);
  });

  it('always lands inside zero and one', () => {
    const value = draftCompletion([{ value: 'a', required: true }, { value: '' }]);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(1);
  });
});
