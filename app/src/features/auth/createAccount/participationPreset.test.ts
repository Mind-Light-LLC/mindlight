import { describe, expect, it } from 'vitest';
import {
  PARTICIPATION_KEYS,
  parseParticipationPreset,
  participationFromPreset,
} from './participationPreset';

describe('parseParticipationPreset', () => {
  it('reads the three presets a link can carry, ignoring case and spaces', () => {
    expect(parseParticipationPreset('give')).toBe('give');
    expect(parseParticipationPreset(' Volunteer ')).toBe('volunteer');
    expect(parseParticipationPreset('BOTH')).toBe('both');
  });

  it('returns nothing for a missing or unknown value', () => {
    expect(parseParticipationPreset(null)).toBeNull();
    expect(parseParticipationPreset(undefined)).toBeNull();
    expect(parseParticipationPreset('')).toBeNull();
    expect(parseParticipationPreset('donor')).toBeNull();
    expect(parseParticipationPreset('admin')).toBeNull();
  });
});

describe('participationFromPreset', () => {
  it('defaults to giving, which is what the donor door has always meant', () => {
    expect(participationFromPreset(null)).toEqual({ donor: true, volunteer: false });
    expect(participationFromPreset('give')).toEqual({ donor: true, volunteer: false });
  });

  it('ticks volunteering alone when the person said they volunteer', () => {
    expect(participationFromPreset('volunteer')).toEqual({ donor: false, volunteer: true });
  });

  it('ticks both when the person gives and volunteers', () => {
    expect(participationFromPreset('both')).toEqual({ donor: true, volunteer: true });
  });

  it('always answers for every participation key', () => {
    for (const preset of ['give', 'volunteer', 'both', null] as const) {
      expect(Object.keys(participationFromPreset(preset)).sort()).toEqual(
        [...PARTICIPATION_KEYS].sort(),
      );
    }
  });
});
