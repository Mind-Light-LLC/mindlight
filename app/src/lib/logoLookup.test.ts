import { describe, expect, it } from 'vitest';
import {
  initialsAvatarUrl,
  logoCandidatesFor,
  logoDomainFor,
  logoUrlFor,
  normalizeStoredLogoUrl,
} from './logoLookup';

/**
 * The whole point of this module is that `logo.clearbit.com` is gone. Probed
 * 2026-08-11: DNS returns no answer, so it fails at connect time rather than
 * with a status code nothing downstream could fall through on. These tests pin
 * that no code path can emit that host again, and that stored rows still
 * carrying it heal on read.
 */
describe('logoDomainFor', () => {
  it('reduces a URL to its registrable domain', () => {
    expect(logoDomainFor('https://www.stripe.com/pricing?x=1')).toBe('stripe.com');
    expect(logoDomainFor('healthebay.org')).toBe('healthebay.org');
    expect(logoDomainFor('HTTP://WWW.Example.ORG/')).toBe('example.org');
  });

  it('refuses anything that is not a domain, rather than building a bad request', () => {
    expect(logoDomainFor('localhost')).toBeNull();
    expect(logoDomainFor('exa')).toBeNull();
    expect(logoDomainFor('')).toBeNull();
    expect(logoDomainFor(null)).toBeNull();
    expect(logoDomainFor(undefined)).toBeNull();
  });
});

describe('logoUrlFor', () => {
  it('returns a working keyless provider with no configuration', () => {
    const url = logoUrlFor('https://stripe.com');
    expect(url).toContain('t3.gstatic.com/faviconV2');
    expect(url).toContain(encodeURIComponent('https://stripe.com'));
  });

  it('never emits the dead host', () => {
    expect(logoUrlFor('https://stripe.com')).not.toContain('clearbit');
  });

  it('is null when there is no usable domain', () => {
    expect(logoUrlFor(null)).toBeNull();
    expect(logoUrlFor('not a domain')).toBeNull();
  });
});

describe('logoCandidatesFor', () => {
  it('orders best first and ends with an avatar that always resolves', () => {
    const candidates = logoCandidatesFor('https://stripe.com', 'Stripe');
    expect(candidates.length).toBeGreaterThanOrEqual(2);
    expect(candidates[0]).toContain('t3.gstatic.com');
    expect(candidates[candidates.length - 1]).toContain('ui-avatars.com');
    expect(candidates.join(' ')).not.toContain('clearbit');
  });

  it('falls back to initials when there is no website at all', () => {
    expect(logoCandidatesFor(null, 'Heal the Bay')).toEqual([initialsAvatarUrl('Heal the Bay')]);
  });

  it('returns nothing when it has neither a domain nor a name to draw', () => {
    expect(logoCandidatesFor(null, '')).toEqual([]);
  });
});

describe('normalizeStoredLogoUrl', () => {
  /**
   * The repair that avoids a data backfill. Thousands of stored rows carry a
   * Clearbit URL, and the domain is recoverable from the path, so a row heals
   * on read even when the caller has no website to hand.
   */
  it('rewrites a dead Clearbit URL using the domain in its own path', () => {
    const healed = normalizeStoredLogoUrl('https://logo.clearbit.com/healthebay.org');
    expect(healed).toContain('t3.gstatic.com');
    expect(healed).toContain(encodeURIComponent('https://healthebay.org'));
  });

  it('leaves a healthy stored URL exactly as it found it', () => {
    const uploaded = 'https://cdn.mindlight.studio/logos/abc.png';
    expect(normalizeStoredLogoUrl(uploaded)).toBe(uploaded);
  });

  it('derives from the website when there is no stored URL', () => {
    expect(normalizeStoredLogoUrl(null, 'https://stripe.com')).toContain('t3.gstatic.com');
  });

  it('is null when it has nothing to work from', () => {
    expect(normalizeStoredLogoUrl(null, null)).toBeNull();
  });

  it('falls back to the website when the Clearbit path is unusable', () => {
    const healed = normalizeStoredLogoUrl('https://logo.clearbit.com/', 'https://stripe.com');
    expect(healed).toContain(encodeURIComponent('https://stripe.com'));
  });
});
