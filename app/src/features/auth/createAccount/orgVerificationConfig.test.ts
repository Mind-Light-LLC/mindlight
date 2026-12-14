import { describe, expect, it } from 'vitest';
import {
  COMPANY_SIZE_OPTIONS,
  ORG_VERIFICATION_CONFIG,
  isOrgVerificationDoor,
} from './orgVerificationConfig';

describe('orgVerificationConfig', () => {
  it('identifies organization verification doors and excludes individual doors', () => {
    expect(isOrgVerificationDoor('nonprofit')).toBe(true);
    expect(isOrgVerificationDoor('foundation')).toBe(true);
    expect(isOrgVerificationDoor('corporate')).toBe(true);
    expect(isOrgVerificationDoor('board')).toBe(true);
    expect(isOrgVerificationDoor('donor')).toBe(false);
    expect(isOrgVerificationDoor('beneficiary')).toBe(false);
  });

  it('defines role-appropriate verification flags and positions for each organization door', () => {
    expect(ORG_VERIFICATION_CONFIG.nonprofit.showEin).toBe(true);
    expect(ORG_VERIFICATION_CONFIG.nonprofit.showOrgSearch).toBe(true);
    expect(ORG_VERIFICATION_CONFIG.nonprofit.showCorporateDetails).toBe(false);
    expect(ORG_VERIFICATION_CONFIG.nonprofit.showInviteToken).toBe(false);
    expect(ORG_VERIFICATION_CONFIG.nonprofit.positions.length).toBeGreaterThan(0);

    expect(ORG_VERIFICATION_CONFIG.corporate.showEin).toBe(false);
    expect(ORG_VERIFICATION_CONFIG.corporate.showOrgSearch).toBe(false);
    expect(ORG_VERIFICATION_CONFIG.corporate.showCorporateDetails).toBe(true);
    expect(ORG_VERIFICATION_CONFIG.corporate.showInviteToken).toBe(true);

    expect(ORG_VERIFICATION_CONFIG.foundation.showInviteToken).toBe(true);
    expect(ORG_VERIFICATION_CONFIG.board.showInviteToken).toBe(true);
    expect(COMPANY_SIZE_OPTIONS).toEqual([
      '1-50 employees',
      '51-250 employees',
      '251-1,000 employees',
      '1,000+ employees',
    ]);
  });
});
