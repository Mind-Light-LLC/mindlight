import { describe, expect, it } from 'vitest';
import {
  buildBeneficiariesProfile,
  buildDonorsVolunteersProfile,
} from './stakeholderCommunityProfiles';

describe('stakeholderCommunityProfiles', () => {
  it('builds valid V8 workspace profiles for Donors/Volunteers and Beneficiaries', () => {
    const dv = buildDonorsVolunteersProfile();
    expect(dv.orgName).toContain('Supporters');
    expect(dv.rooms[0].modules.length).toBe(5);

    const ben = buildBeneficiariesProfile();
    expect(ben.orgName).toContain('Services');
    expect(ben.rooms[0].modules.length).toBe(5);
  });
});
