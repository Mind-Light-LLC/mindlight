import { describe, expect, it } from 'vitest';
import { HARBOR_CIVIC_ARTS_LOGO_DATA_URI, resolveOrgLogoUrl } from './orgLogoUrl';

describe('resolveOrgLogoUrl', () => {
  it('prefers explicit fallbackLogoUrl, then logo_url, logoUrl, and logo trimmed', () => {
    expect(
      resolveOrgLogoUrl(
        { logo_url: 'https://cdn.example/db.png' },
        '  https://cdn.example/fb.png ',
      ),
    ).toBe('https://cdn.example/fb.png');
    expect(resolveOrgLogoUrl({ logo_url: ' https://cdn.example/db.png ' })).toBe(
      'https://cdn.example/db.png',
    );
    expect(resolveOrgLogoUrl({ logoUrl: 'https://cdn.example/camel.png' })).toBe(
      'https://cdn.example/camel.png',
    );
    expect(resolveOrgLogoUrl({ logo: 'https://cdn.example/short.png' })).toBe(
      'https://cdn.example/short.png',
    );
  });

  it('resolves the Harbor Civic Arts mark by id or name when no custom logo is stored', () => {
    expect(resolveOrgLogoUrl({ id: 'harbor-civic-arts-youth', logo_url: null })).toBe(
      HARBOR_CIVIC_ARTS_LOGO_DATA_URI,
    );
    expect(resolveOrgLogoUrl({ id: 'other-id', name: 'Harbor Civic Arts & Youth Center' })).toBe(
      HARBOR_CIVIC_ARTS_LOGO_DATA_URI,
    );
    expect(resolveOrgLogoUrl(null, null, 'Harbor Civic Arts Foundation')).toBe(
      HARBOR_CIVIC_ARTS_LOGO_DATA_URI,
    );
  });

  it('lets an uploaded logo override the built-in Harbor Civic Arts mark', () => {
    expect(
      resolveOrgLogoUrl({
        id: 'harbor-civic-arts-youth',
        name: 'Harbor Civic Arts & Youth Center',
        logo_url: 'https://cdn.example/custom-harbor.webp',
      }),
    ).toBe('https://cdn.example/custom-harbor.webp');
  });

  it('returns null for organizations without a stored logo', () => {
    expect(
      resolveOrgLogoUrl({ id: 'org-1', name: 'Riverbend Kitchen', logo_url: '   ' }),
    ).toBeNull();
    expect(resolveOrgLogoUrl(null)).toBeNull();
  });
});
