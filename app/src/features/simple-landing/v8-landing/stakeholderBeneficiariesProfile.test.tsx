import { describe, expect, it } from 'vitest';
import { buildBeneficiariesProfile } from './stakeholderBeneficiariesProfile';

describe('buildBeneficiariesProfile', () => {
  it('builds a full 5-card Beneficiaries workspace with pantry, utility credit, and privacy lock', () => {
    const profile = buildBeneficiariesProfile();
    expect(profile.rooms[0].modules).toHaveLength(5);
    expect(profile.rooms[0].modules[1].card.title).toBe('Utility Assistance');
    expect(profile.rooms[0].modules[3].card.title).toBe('Household Privacy Lock');
  });
});
