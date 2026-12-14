import { describe, expect, it } from 'vitest';
import { compareDiscoveryMarkerPriority, getDiscoveryPartnerScore } from './utils';
import type { DiscoveryNonprofit } from './types';

const org = (over: Partial<DiscoveryNonprofit> = {}): DiscoveryNonprofit =>
  ({ id: 'x', name: 'Org', category: 'Education', ...over }) as unknown as DiscoveryNonprofit;

/**
 * The point of these: a logo-less bulk import must be able to win a pin slot.
 * Logo presence used to be the first sort key AND a +200 score bonus, so every
 * onboarded org without art sorted under the handful that had it and was cut by
 * the tier cap. It was in the feed, counted in the sidebar, invisible on the globe.
 */
describe('marker priority no longer weighs an uploaded logo', () => {
  it('scores two otherwise identical orgs the same with and without a logo', () => {
    const withLogo = org({ logo_url: 'https://example.org/logo.png' });
    const withoutLogo = org({});
    expect(getDiscoveryPartnerScore(withLogo)).toBe(getDiscoveryPartnerScore(withoutLogo));
  });

  it('does not order a logo-less org behind one that only differs by its logo', () => {
    const withLogo = org({ id: 'a', logo_url: 'https://example.org/logo.png' });
    const withoutLogo = org({ id: 'b' });
    expect(compareDiscoveryMarkerPriority(withLogo, withoutLogo)).toBe(0);
    expect(compareDiscoveryMarkerPriority(withoutLogo, withLogo)).toBe(0);
  });

  it('still ranks a real signal above a logo', () => {
    const verifiedNoLogo = org({ id: 'a', is_verified: true });
    const unverifiedWithLogo = org({ id: 'b', logo_url: 'https://example.org/logo.png' });
    expect(compareDiscoveryMarkerPriority(verifiedNoLogo, unverifiedWithLogo)).toBeLessThan(0);
  });

  it('keeps the rest of the partner ladder intact', () => {
    const founding = org({ quality_tier: 'founding_partner' });
    const priority = org({ is_priority: true });
    const verified = org({ is_verified: true });
    const plain = org({});
    expect(getDiscoveryPartnerScore(founding)).toBeGreaterThan(getDiscoveryPartnerScore(priority));
    expect(getDiscoveryPartnerScore(priority)).toBeGreaterThan(getDiscoveryPartnerScore(verified));
    expect(getDiscoveryPartnerScore(verified)).toBeGreaterThan(getDiscoveryPartnerScore(plain));
    expect(getDiscoveryPartnerScore(plain)).toBe(0);
  });

  it('sorts a mixed batch without letting logo presence decide the cut', () => {
    const batch = [
      org({ id: 'plain-1' }),
      org({ id: 'logo-only', logo_url: 'https://example.org/a.png' }),
      org({ id: 'verified', is_verified: true }),
      org({ id: 'plain-2' }),
      org({ id: 'founding', quality_tier: 'founding_partner' }),
    ];
    const ordered = [...batch].sort(compareDiscoveryMarkerPriority).map((entry) => entry.id);
    expect(ordered[0]).toBe('founding');
    expect(ordered[1]).toBe('verified');
    // The three zero-score orgs keep their input order; the logo does not promote one.
    expect(ordered.slice(2)).toEqual(['plain-1', 'logo-only', 'plain-2']);
  });
});
