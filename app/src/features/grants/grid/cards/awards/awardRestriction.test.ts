import { describe, expect, it } from 'vitest';
import { recordedRestriction, restrictionLabel } from './awardRestriction';

describe('recordedRestriction', () => {
  it('reads the kind the award form wrote at the start of the notes', () => {
    expect(recordedRestriction('Time Restricted · Report due 2027-06-30')).toBe('Time Restricted');
    expect(recordedRestriction('Unrestricted')).toBe('Unrestricted');
  });

  it('falls back to a seeded milestone description', () => {
    expect(recordedRestriction(null, [null, 'Restriction: Program Restricted'])).toBe(
      'Program Restricted',
    );
  });

  it('returns null rather than guessing when nothing was recorded', () => {
    expect(recordedRestriction('Board asked for a site visit', ['Quarterly check-in'])).toBeNull();
    expect(recordedRestriction(undefined)).toBeNull();
    expect(restrictionLabel(null)).toBe('Restriction not recorded');
  });
});
