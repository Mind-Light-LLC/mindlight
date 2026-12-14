import { describe, expect, it } from 'vitest';
import {
  bucketIndex,
  dayOf,
  inPeriod,
  periodBounds,
  periodBuckets,
  periodPace,
} from './financePeriod';

const NOV_16 = new Date(2026, 10, 16);
const labels = (buckets: ReturnType<typeof periodBuckets>) =>
  buckets.map((b) => `${b.label}${b.future ? '+' : ''}`);

describe('financePeriod', () => {
  it('bounds the month, quarter and year holding the day, the last day excluded', () => {
    expect(periodBounds('month', NOV_16)).toEqual({ start: '2026-11-01', end: '2026-12-01' });
    expect(periodBounds('quarter', NOV_16)).toEqual({ start: '2026-10-01', end: '2027-01-01' });
    expect(periodBounds('year', NOV_16)).toEqual({ start: '2026-01-01', end: '2027-01-01' });
    expect(periodBounds('quarter', new Date(2026, 1, 3))).toEqual({
      start: '2026-01-01',
      end: '2026-04-01',
    });
  });

  it('places a stored day in a period by its first ten characters, and never an empty one', () => {
    const quarter = periodBounds('quarter', NOV_16);
    const days = ['2026-10-01T00:00:00Z', '2026-12-31', '2027-01-01', '2026-09-30', null];
    expect(days.map((day) => inPeriod(dayOf(day), quarter))).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });

  it('draws a bar a month for a year or quarter, and a bar a week for a month', () => {
    expect(labels(periodBuckets('quarter', NOV_16))).toEqual(['O', 'N', 'D+']);
    expect(periodBuckets('year', NOV_16)).toHaveLength(12);
    const month = periodBuckets('month', NOV_16);
    expect(labels(month)).toEqual(['1', '8', '15', '22+', '29+']);
    expect(labels(periodBuckets('month', new Date(2026, 1, 10)))).toEqual(['1', '8', '15+', '22+']);
    expect(bucketIndex('2026-11-21', month)).toBe(2);
    expect(bucketIndex('2026-10-31', month)).toBe(-1);
  });

  it('says how far through the period today is, counting today', () => {
    expect(periodPace('month', new Date(2026, 10, 30))).toBe(1);
    expect(periodPace('month', NOV_16)).toBeCloseTo(16 / 30);
    expect(periodPace('quarter', NOV_16)).toBeCloseTo(47 / 92);
  });
});
