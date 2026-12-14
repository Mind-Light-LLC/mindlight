import { afterEach, describe, expect, it } from 'vitest';
import { readCachedPersonaPill, writeCachedPersonaPill } from './personaPillCache';
import type { PersonaCta } from './personaNavigation';

const dashboardCta: PersonaCta = {
  primaryLabel: 'Go to dashboard',
  primaryCompactLabel: 'My dashboard',
  primaryAction: 'link',
  primaryHref: '/dashboard/np-1',
};

describe('personaPillCache', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('round-trips a resolved link pill for the same user', () => {
    writeCachedPersonaPill('u1', dashboardCta);
    expect(readCachedPersonaPill('u1')).toEqual({
      href: '/dashboard/np-1',
      label: 'My dashboard',
    });
  });

  it('does not return a cached pill to a different user', () => {
    writeCachedPersonaPill('u1', dashboardCta);
    expect(readCachedPersonaPill('u2')).toBeNull();
  });

  it('returns null when no user id is given', () => {
    writeCachedPersonaPill('u1', dashboardCta);
    expect(readCachedPersonaPill(null)).toBeNull();
    expect(readCachedPersonaPill(undefined)).toBeNull();
  });

  it('never persists non-link (loading / signed-out) primaries', () => {
    writeCachedPersonaPill('u1', { primaryLabel: 'Loading…', primaryAction: 'scroll' });
    expect(readCachedPersonaPill('u1')).toBeNull();
  });

  it('falls back to primaryLabel when no compact label is set', () => {
    writeCachedPersonaPill('u1', {
      primaryLabel: 'Funding desk',
      primaryAction: 'link',
      primaryHref: '/funder',
    });
    expect(readCachedPersonaPill('u1')).toEqual({ href: '/funder', label: 'Funding desk' });
  });
});
