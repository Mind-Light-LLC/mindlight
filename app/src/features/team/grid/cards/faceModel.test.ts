import { describe, expect, it } from 'vitest';
import { readOf } from '../data/teamPageData';
import { SUMMARY_LINE, countText, plural, readNotReady } from './faceModel';

describe('readNotReady', () => {
  it('is loading, or failed with the face own sentence, until the read is ready', () => {
    expect(readNotReady(readOf(true, null), 'Could not load.')).toEqual({ state: 'loading' });
    expect(readNotReady(readOf(false, 'timeout'), 'Could not load.')).toEqual({
      state: 'failed',
      sentence: 'Could not load.',
    });
    expect(readNotReady(readOf(false, null), 'Could not load.')).toBeNull();
  });
});

describe('plural and countText', () => {
  it('picks the singular for exactly one', () => {
    expect(plural(1, 'seat', 'seats')).toBe('seat');
    expect([plural(0, 'seat', 'seats'), plural(2, 'seat', 'seats')]).toEqual(['seats', 'seats']);
  });

  it('formats counts and exposes summary line', () => {
    expect(countText(-3)).toBe('0');
    expect(countText(1234.4)).toBe('1,234');
    expect(SUMMARY_LINE).toBe('Totals only.');
  });
});
