import { describe, it, expect } from 'vitest';
import {
  buildMapProfileUrl,
  buildNonprofitProfileUrl,
  DISCOVERY_PROFILE_QUERY_KEY,
  slugifyOrgName,
} from './discoveryProfileRouting';

/**
 * Two URLs address one organization and they are not interchangeable. These
 * tests pin which is which, because the bug T001 records is exactly a public,
 * shareable link built from the in-map one.
 */
describe('buildNonprofitProfileUrl', () => {
  it('builds the canonical crawlable path', () => {
    expect(buildNonprofitProfileUrl('9f1c-abc')).toBe('/nonprofit/9f1c-abc');
  });

  it('matches the /nonprofit/:id route rather than a map query param', () => {
    const url = buildNonprofitProfileUrl('some-org');
    expect(url.startsWith('/nonprofit/')).toBe(true);
    expect(url).not.toContain('?');
    expect(url).not.toContain(DISCOVERY_PROFILE_QUERY_KEY);
  });

  it('accepts a name slug, which is what the sitemap emits', () => {
    // scripts/tools/seo/nonprofitSitemap.mjs writes /nonprofit/<slugifyOrgName>.
    expect(buildNonprofitProfileUrl(slugifyOrgName('Feeding America!'))).toBe(
      '/nonprofit/feeding-america',
    );
  });

  it('encodes an identifier that would otherwise break the path', () => {
    expect(buildNonprofitProfileUrl('a/b?c')).toBe('/nonprofit/a%2Fb%3Fc');
  });
});

describe('buildMapProfileUrl stays the in-map deep link', () => {
  it('still targets /map with the profile query key', () => {
    expect(buildMapProfileUrl('abc')).toBe('/map?profile=abc');
  });

  it('is a different address from the canonical one', () => {
    expect(buildMapProfileUrl('abc')).not.toBe(buildNonprofitProfileUrl('abc'));
  });
});
