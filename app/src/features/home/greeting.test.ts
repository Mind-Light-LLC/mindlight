import { describe, expect, it } from 'vitest';
import {
  GREETING_FALLBACK_NAME,
  bucketForHour,
  firstNameFrom,
  greetingTimeKeyForHour,
  timeKeyForBucket,
  type GreetingBucket,
  type GreetingTimeKey,
} from './greeting';

describe('firstNameFrom', () => {
  it('returns the first token of a full name', () => {
    expect(firstNameFrom('Dishant Pujara')).toBe('Dishant');
    expect(firstNameFrom('  Ada  Lovelace ')).toBe('Ada');
  });

  it('falls back to "there" for missing or empty input', () => {
    expect(firstNameFrom(null)).toBe(GREETING_FALLBACK_NAME);
    expect(firstNameFrom(undefined)).toBe(GREETING_FALLBACK_NAME);
    expect(firstNameFrom('   ')).toBe(GREETING_FALLBACK_NAME);
  });
});

/**
 * The bug these cover: the headline used to read the two-valued palette scene,
 * so it said "Evening" from 17:00 to 04:59 and "Morning" at 3pm, and the word
 * "afternoon" appeared nowhere in the product. Every hour of the day now has to
 * land on the key a person would actually use out loud.
 */

describe('bucketForHour', () => {
  const cases: Array<[number, GreetingBucket]> = [
    [5, 'morning'],
    [10, 'morning'],
    [11, 'midday'],
    [13, 'midday'],
    [14, 'afternoon'],
    [16, 'afternoon'],
    [17, 'evening'],
    [20, 'evening'],
    [21, 'lateNight'],
    [23, 'lateNight'],
    [0, 'lateNight'],
    [4, 'lateNight'],
  ];
  it.each(cases)('hour %i -> %s', (hour, bucket) => {
    expect(bucketForHour(hour)).toBe(bucket);
  });
});

describe('timeKeyForBucket', () => {
  it('folds midday into afternoon and lateNight into night', () => {
    expect(timeKeyForBucket('midday')).toBe('afternoon');
    expect(timeKeyForBucket('afternoon')).toBe('afternoon');
    expect(timeKeyForBucket('lateNight')).toBe('night');
    expect(timeKeyForBucket('morning')).toBe('morning');
    expect(timeKeyForBucket('evening')).toBe('evening');
  });
});

describe('greetingTimeKeyForHour', () => {
  const cases: Array<[number, GreetingTimeKey]> = [
    [0, 'night'],
    [4, 'night'],
    [5, 'morning'],
    [9, 'morning'],
    [10, 'morning'],
    [11, 'afternoon'],
    [12, 'afternoon'],
    [15, 'afternoon'],
    [16, 'afternoon'],
    [17, 'evening'],
    [19, 'evening'],
    [20, 'evening'],
    [21, 'night'],
    [23, 'night'],
  ];
  it.each(cases)('hour %i -> %s', (hour, key) => {
    expect(greetingTimeKeyForHour(hour)).toBe(key);
  });

  it('covers all 24 hours with a known key', () => {
    const keys = new Set<GreetingTimeKey>(['morning', 'afternoon', 'evening', 'night']);
    for (let hour = 0; hour < 24; hour += 1) {
      expect(keys.has(greetingTimeKeyForHour(hour))).toBe(true);
    }
  });

  it('says afternoon at 3pm, which the old binary scene called morning', () => {
    expect(greetingTimeKeyForHour(15)).toBe('afternoon');
  });

  it('does not say evening at 2am, which the old binary scene did', () => {
    expect(greetingTimeKeyForHour(2)).toBe('night');
  });
});
