import { describe, expect, it } from 'vitest';
import { extractQueryPlace } from './queryPlaceIntent';

describe('extractQueryPlace', () => {
  it('extracts a place after a preposition', () => {
    expect(extractQueryPlace('food banks in Paris')).toBe('Paris');
    expect(extractQueryPlace('shelters near Berlin')).toBe('Berlin');
    expect(extractQueryPlace('orgs around Los Angeles, CA')).toBe('Los Angeles, CA');
  });

  it('trims a trailing cause clause so only the place is geocoded', () => {
    expect(extractQueryPlace('groups near Berlin doing youth work')).toBe('Berlin');
    expect(extractQueryPlace('orgs in Nairobi helping with clean water')).toBe('Nairobi');
  });

  it('returns null when the query carries no place intent', () => {
    expect(extractQueryPlace('assistance with domestic abuse')).toBeNull();
    expect(extractQueryPlace('after-school tutoring')).toBeNull();
    expect(extractQueryPlace('')).toBeNull();
  });

  it('ignores places too short to geocode meaningfully', () => {
    expect(extractQueryPlace('orgs in LA')).toBeNull();
  });
});
