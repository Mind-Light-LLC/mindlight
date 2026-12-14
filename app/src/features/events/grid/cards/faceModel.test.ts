import { describe, expect, it } from 'vitest';
import { readOf } from '../data/eventsPageData';
import { dayLabel, dayStart, plural, readNotReady } from './faceModel';

describe('faceModel', () => {
  it('is loading or failed with the face sentence until the read is ready', () => {
    expect(readNotReady(readOf(true, null), 'Could not load.')).toEqual({ state: 'loading' });
    const failed = readNotReady(readOf(false, 'offline'), 'Could not load.');
    expect(failed).toEqual({ state: 'failed', sentence: 'Could not load.' });
    expect(readNotReady(readOf(false, null), 'Could not load.')).toBeNull();
  });

  it('words counts and days in the viewer own time zone', () => {
    expect([plural(1, 'seat', 'seats'), plural(0, 'seat', 'seats')]).toEqual(['seat', 'seats']);
    expect(dayLabel(new Date(2026, 11, 1, 18))).toBe('Dec 1');
    expect(dayStart(new Date(2026, 11, 1, 18))).toBe(new Date(2026, 11, 1).getTime());
  });
});
