import { describe, expect, it } from 'vitest';
import { isMindLightVideoPartner } from './mindLightVideoPartners';
import type { DiscoveryNonprofit } from '../types';

const partner = (name: string): DiscoveryNonprofit => ({ id: 'x', name });

describe('isMindLightVideoPartner', () => {
  it('matches the curated Mind Light Films roster', () => {
    expect(isMindLightVideoPartner(partner('CARECEN-LA'))).toBe(true);
    expect(isMindLightVideoPartner(partner('STARS in Pasadena'))).toBe(true);
    expect(isMindLightVideoPartner(partner('All Peoples Community Center'))).toBe(true);
    expect(isMindLightVideoPartner(partner('East Meets West Parent Education Club'))).toBe(true);
    expect(isMindLightVideoPartner(partner('Meals on Wheels: Culver Palms'))).toBe(true);
    expect(isMindLightVideoPartner(partner('Culver Palms Meals on Wheels'))).toBe(true);
  });

  it('does not treat every org with a video as a partner', () => {
    expect(isMindLightVideoPartner(partner('Project Angel Food'))).toBe(false);
    expect(isMindLightVideoPartner(partner('STARS Foundation'))).toBe(false);
  });
});

describe('isVideoPartner', () => {
  it('delegates to the curated roster', async () => {
    const { isVideoPartner } = await import('../utils');
    expect(isVideoPartner(partner('Project Angel Food'))).toBe(false);
    expect(isVideoPartner(partner('STARS in Pasadena'))).toBe(true);
  });
});
