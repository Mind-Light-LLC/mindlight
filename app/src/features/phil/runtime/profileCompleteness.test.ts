import { describe, expect, it } from 'vitest';
import { getProfileCompleteness, type ProfileCompletenessInput } from './profileCompleteness';

const emptyInput: ProfileCompletenessInput = {
  nonprofit: null,
  counts: { programs: 0, team: 0, financials: 0 },
};

const midInput: ProfileCompletenessInput = {
  nonprofit: {
    mission_statement: 'We help kids learn to read.',
    ein: '12-3456789',
    location: 'Brooklyn, NY',
    category: 'Education',
    logo_url: 'https://mindlight.studio/logo.png',
  },
  counts: { programs: 2, team: 0, financials: 0 },
};

const workingInput: ProfileCompletenessInput = {
  nonprofit: {
    mission_statement: 'We help kids learn to read.',
    ein: '12-3456789',
    location: 'Brooklyn, NY',
    category: 'Education',
    logo_url: 'https://mindlight.studio/logo.png',
    website_url: 'https://example.org',
    email: 'hi@example.org',
    phone: '555-0100',
    latitude: 40.6782,
    longitude: -73.9442,
    primary_beneficiaries: ['Children'],
  },
  counts: { programs: 3, team: 5, financials: 4 },
};

describe('getProfileCompleteness', () => {
  it('returns 0 percent when no fields are filled', () => {
    const result = getProfileCompleteness(emptyInput);
    expect(result.pct).toBe(0);
    expect(result.fields.every((f) => f.done === false)).toBe(true);
    expect(result.fieldsRemaining).toContain('mission');
    expect(result.fieldsRemaining).toContain('programs');
  });

  it('sorts fieldsRemaining by weight descending', () => {
    const result = getProfileCompleteness(emptyInput);
    const remaining = result.fieldsRemaining;
    expect(remaining[0]).toBe('mission');
    expect(remaining[1]).toBe('programs');
  });

  it('returns a mid-range percent when some fields are filled', () => {
    const result = getProfileCompleteness(midInput);
    expect(result.pct).toBeGreaterThan(20);
    expect(result.pct).toBeLessThan(80);
    expect(result.fields.find((f) => f.key === 'mission')?.done).toBe(true);
    expect(result.fields.find((f) => f.key === 'team')?.done).toBe(false);
    expect(result.fieldsRemaining).toContain('team');
    expect(result.fieldsRemaining).not.toContain('mission');
  });

  it('returns a high percent when most fields are filled', () => {
    const result = getProfileCompleteness(workingInput);
    expect(result.pct).toBeGreaterThanOrEqual(80);
    expect(result.fields.find((f) => f.key === 'financials')?.done).toBe(true);
    expect(result.fields.find((f) => f.key === 'team')?.done).toBe(true);
    expect(result.fields.find((f) => f.key === 'map_pin')?.done).toBe(true);
  });

  it('treats description as a fallback for mission', () => {
    const result = getProfileCompleteness({
      nonprofit: { description: 'A nonprofit that does good work' },
      counts: { programs: 0, team: 0, financials: 0 },
    });
    expect(result.fields.find((f) => f.key === 'mission')?.done).toBe(true);
  });

  it('treats contact_email as a fallback for email', () => {
    const result = getProfileCompleteness({
      nonprofit: { contact_email: 'hi@example.org' },
      counts: { programs: 0, team: 0, financials: 0 },
    });
    expect(result.fields.find((f) => f.key === 'email')?.done).toBe(true);
  });

  it('requires both latitude and longitude for map_pin', () => {
    const onlyLat = getProfileCompleteness({
      nonprofit: { latitude: 40.6782 },
      counts: { programs: 0, team: 0, financials: 0 },
    });
    expect(onlyLat.fields.find((f) => f.key === 'map_pin')?.done).toBe(false);

    const both = getProfileCompleteness({
      nonprofit: { latitude: 40.6782, longitude: -73.9442 },
      counts: { programs: 0, team: 0, financials: 0 },
    });
    expect(both.fields.find((f) => f.key === 'map_pin')?.done).toBe(true);
  });

  it('does not count a single-member team as a completed team field', () => {
    const single = getProfileCompleteness({
      nonprofit: null,
      counts: { programs: 0, team: 1, financials: 0 },
    });
    expect(single.fields.find((f) => f.key === 'team')?.done).toBe(false);

    const multi = getProfileCompleteness({
      nonprofit: null,
      counts: { programs: 0, team: 2, financials: 0 },
    });
    expect(multi.fields.find((f) => f.key === 'team')?.done).toBe(true);
  });
});
