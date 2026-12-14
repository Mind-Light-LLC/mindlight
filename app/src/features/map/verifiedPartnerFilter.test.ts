/**
 * "Verified Only" is a filter, not a badge, and the two answer different questions.
 *
 * The filter asks which orgs a donor narrowing to people we stand behind should still
 * see. The badge asks whether an org earned transparency verification. This file pins
 * the difference, because merging them has an obvious-looking fix in both directions
 * and both are wrong.
 */
import { describe, expect, it } from 'vitest';
import { isNonprofitVerified, isVerifiedPartner, isVideoPartner } from './utils';
import type { DiscoveryNonprofit } from './types';

const org = (over: Partial<DiscoveryNonprofit> = {}): DiscoveryNonprofit => ({
  id: 'np-1',
  name: 'Plain Import Nonprofit',
  ...over,
});

/** As they arrive from a bulk import: no partnership tier, no earned verification. */
const untagged = (name: string) =>
  org({ name, quality_tier: 'normal', plan_type: 'free', verification_status: 'unverified' });

describe('isVerifiedPartner', () => {
  it('passes a Mind Light film partner carrying no partnership tier at all', () => {
    const stars = untagged('STARS');
    expect(isVideoPartner(stars)).toBe(true);
    expect(isVerifiedPartner(stars)).toBe(true);
  });

  it('still passes the partnership tiers it always did', () => {
    expect(isVerifiedPartner(org({ plan_type: 'verified_partner' }))).toBe(true);
    expect(isVerifiedPartner(org({ quality_tier: 'founding_partner' }))).toBe(true);
  });

  it('still refuses an ordinary import', () => {
    expect(isVerifiedPartner(untagged('Plain Import Nonprofit'))).toBe(false);
  });
});

describe('isNonprofitVerified stays strict', () => {
  it('does not hand a film partner the badge', () => {
    const stars = untagged('STARS');
    expect(isVerifiedPartner(stars)).toBe(true);
    expect(isNonprofitVerified(stars)).toBe(false);
  });

  it('reads only earned verification_status', () => {
    expect(isNonprofitVerified(org({ verification_status: 'document_verified' }))).toBe(true);
    expect(isNonprofitVerified(org({ verification_status: 'email_verified' }))).toBe(false);
  });
});
