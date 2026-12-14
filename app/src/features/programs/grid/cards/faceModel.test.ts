import { describe, expect, it } from 'vitest';
import { readOf } from '../data/programsPageData';
import { countText, plural, readNotReady } from './faceModel';

describe('readNotReady', () => {
  it('draws loading, then could not load with the sentence it is given, then steps aside', () => {
    const sentence = 'Could not load your programs.';
    expect(readNotReady(readOf(true, null), sentence)).toEqual({ state: 'loading' });
    expect(readNotReady(readOf(false, 'Network down'), sentence)).toEqual({
      state: 'failed',
      sentence,
    });
    expect(readNotReady(readOf(false, null), sentence)).toBeNull();
  });
});

describe('plural', () => {
  it.each([
    [0, 'people'],
    [1, 'person'],
    [2, 'people'],
  ])('reads %i as %s', (count, word) => {
    expect(plural(count, 'person', 'people')).toBe(word);
  });
});

describe('countText', () => {
  it('formats non-negative rounded counts with thousands separators', () => {
    expect([0, -3, 1234.6].map(countText)).toEqual(['0', '0', '1,235']);
  });
});
