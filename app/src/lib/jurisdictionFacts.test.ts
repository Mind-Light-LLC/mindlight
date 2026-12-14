import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  canConnectGivingRail,
  effectiveRailFor,
  GRANT_SOURCED_COUNTRIES,
  hasGrantSources,
  jurisdictionFactsFor,
  resolveCountryCode,
} from './jurisdictionFacts';

/**
 * The source registry the grant scan actually queries, read off disk.
 *
 * Resolved from the vitest root rather than `import.meta.url`, which Vite serves
 * as an http URL that `readFileSync` rejects. The file sits outside `src/` on
 * purpose: it belongs to the Edge runtime, and reading it here is a test-only
 * assertion, not an import, so no cross-runtime dependency enters the bundle.
 */
function loadGrantSources(): Array<{ country?: string; enabled?: boolean }> {
  const path = resolve(process.cwd(), 'supabase/functions/_shared/grantSources.json');
  return JSON.parse(readFileSync(path, 'utf8')) as Array<{ country?: string; enabled?: boolean }>;
}

describe('GRANT_SOURCED_COUNTRIES', () => {
  // This is the drift gate. The mirror exists because the client cannot import
  // the Deno registry, so the one thing that must never rot is the claim about
  // which countries a scan can serve. Adding a Canadian source to
  // grantSources.json without widening this set fails here.
  it('matches the countries with an enabled source in grantSources.json', () => {
    const expected = new Set(
      loadGrantSources()
        .filter((source) => source.enabled === true)
        .map((source) => (source.country ?? '').trim().toUpperCase())
        .filter((country) => country.length > 0),
    );

    expect([...GRANT_SOURCED_COUNTRIES].sort()).toEqual([...expected].sort());
  });

  it('does not claim a country whose only sources are disabled', () => {
    const enabledCountries = new Set(
      loadGrantSources()
        .filter((source) => source.enabled === true)
        .map((source) => source.country),
    );

    for (const country of GRANT_SOURCED_COUNTRIES) {
      expect(enabledCountries.has(country)).toBe(true);
    }
  });
});

describe('resolveCountryCode', () => {
  it('reads the stored resolution ahead of the raw country column', () => {
    expect(resolveCountryCode({ jurisdiction_code: 'CA', country: 'US' })).toBe('CA');
  });

  it('falls back to the country column when no jurisdiction is resolved yet', () => {
    expect(resolveCountryCode({ jurisdiction_code: null, country: 'AU' })).toBe('AU');
  });

  it('defaults a row carrying neither to the US, so no backfill is required', () => {
    expect(resolveCountryCode({})).toBe('US');
    expect(resolveCountryCode({ jurisdiction_code: null, country: null })).toBe('US');
  });

  it('tolerates case and surrounding space the way the registry does', () => {
    expect(resolveCountryCode({ country: ' ca ' })).toBe('CA');
  });
});

describe('effectiveRailFor', () => {
  it('gives the United States the direct processor rail', () => {
    expect(effectiveRailFor('US')).toBe('stripe_direct');
  });

  it('fails closed to held for a country with no deployed rail', () => {
    // Canada declares partner_delegated, but no partner adapter is wired, so
    // the effective rail is held. Claiming otherwise is the bug this prevents.
    expect(effectiveRailFor('CA')).toBe('held');
    expect(effectiveRailFor('AU')).toBe('held');
  });

  it('fails closed for a country the registry has never heard of', () => {
    expect(effectiveRailFor('ZZ')).toBe('held');
    expect(effectiveRailFor('')).toBe('held');
  });
});

describe('canConnectGivingRail', () => {
  it('offers a connect step only for the direct processor rail', () => {
    expect(canConnectGivingRail('stripe_direct')).toBe(true);
  });

  it('does not offer one for a delegated partner rail or a held rail', () => {
    // A partner rail is the partner's to operate and a held rail has nothing
    // behind the button, so in both cases there is nothing to connect.
    expect(canConnectGivingRail('partner_delegated')).toBe(false);
    expect(canConnectGivingRail('held')).toBe(false);
  });
});

describe('jurisdictionFactsFor', () => {
  it('resolves a US org to wired grants and a connectable rail', () => {
    expect(jurisdictionFactsFor({ country: 'US' })).toEqual({
      countryCode: 'US',
      grantSourcesWired: true,
      givingRail: 'stripe_direct',
    });
  });

  it('resolves a Canadian org to no grant sources and a held rail', () => {
    expect(jurisdictionFactsFor({ jurisdiction_code: 'CA' })).toEqual({
      countryCode: 'CA',
      grantSourcesWired: false,
      givingRail: 'held',
    });
  });

  it('agrees with the single-fact lookups', () => {
    const facts = jurisdictionFactsFor({ country: 'GB' });

    expect(facts.grantSourcesWired).toBe(hasGrantSources('GB'));
    expect(facts.givingRail).toBe(effectiveRailFor('GB'));
  });
});
