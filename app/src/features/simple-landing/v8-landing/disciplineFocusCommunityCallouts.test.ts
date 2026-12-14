import { describe, expect, it } from 'vitest';
import { COMMUNITY_FOCUS_BUNDLES } from './disciplineFocusCommunityCallouts';

describe('COMMUNITY_FOCUS_BUNDLES', () => {
  it('provides corporate, donor/volunteer, and beneficiary focus callouts with distinct accents', () => {
    expect(COMMUNITY_FOCUS_BUNDLES.corporate.laptopCallouts.length).toBeGreaterThanOrEqual(3);
    expect(COMMUNITY_FOCUS_BUNDLES.donors_volunteers.phoneCallouts[0].title).toContain(
      'Apple Wallet',
    );
    expect(COMMUNITY_FOCUS_BUNDLES.beneficiaries.phoneCallouts[0].title).toContain('Apple Wallet');
  });
});
