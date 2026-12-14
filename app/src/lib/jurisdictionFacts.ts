/**
 * The two jurisdiction facts the client needs to stop offering non-US
 * organizations actions that cannot complete.
 *
 * WHY THIS FILE EXISTS AT ALL. The authoritative jurisdiction registry is Deno
 * code under `supabase/functions/_shared/jurisdiction/`, and `tsconfig.json`
 * excludes `supabase/functions` from the app build. The client cannot import it,
 * so this is a deliberate, deliberately small mirror: not the 19-country
 * registry, only the two derived booleans Home branches on.
 *
 * WHAT IT MIRRORS, AND HOW EACH HALF STAYS HONEST:
 *
 *   1. `GRANT_SOURCED_COUNTRIES` mirrors nothing by hand. It is the set of
 *      countries with at least one ENABLED source in
 *      `supabase/functions/_shared/grantSources.json`, and
 *      `jurisdictionFacts.test.ts` reads that file off disk and fails if this
 *      set drifts from it. That JSON is the registry the scan actually queries,
 *      so it is a stronger source of truth than the registry profile's
 *      hand-maintained `grants.wired` flag (the two agree today).
 *
 *   2. `EFFECTIVE_RAIL_BY_COUNTRY` mirrors the OUTPUT of `effectiveRail()` in
 *      `_shared/jurisdiction/jurisdictionRegistry.ts`. That function returns a
 *      non-held rail only for a country in its `RAIL_ENABLED_COUNTRIES` set,
 *      which is a DEPLOYMENT fact (how the processor and partner adapters are
 *      configured), not a country fact. So the honest client mirror is a map of
 *      the rails actually deployed, defaulting to `held`. It fails closed: a
 *      country absent from the map gets `held`, which suppresses the connect
 *      offer rather than inventing one.
 *
 * NO DRIFT GATE IS POSSIBLE FOR (2) FROM `main`. The registry is not on `main`
 * yet (it lands with `feat/jurisdiction-consent-spine`), so no test here can
 * compare against it. When that branch lands, the pairing to keep in step is
 * this map and `RAIL_ENABLED_COUNTRIES`.
 *
 * Pure data plus pure lookups. No I/O, no React, no `any`.
 */

/**
 * Who takes the gift, and therefore whether there is anything for the
 * organization to connect. Mirrors `GivingRail` in the Edge registry.
 */
export type GivingRail = 'stripe_direct' | 'partner_delegated' | 'held';

/** The resolved jurisdiction facts a surface branches on. */
export interface JurisdictionFacts {
  /** ISO 3166-1 alpha-2, uppercase. */
  countryCode: string;
  /**
   * True when at least one enabled grant source covers this country, i.e. when
   * a scan can return a non-empty result. False means offering a scan is a
   * guaranteed dead end.
   */
  grantSourcesWired: boolean;
  /** The rail that actually works here today, not the one the country declares. */
  givingRail: GivingRail;
}

/**
 * Countries with at least one ENABLED source in `grantSources.json`.
 * Asserted against that file by this module's test. Today: the United States,
 * whose federal and state portals are the only ones in the registry.
 */
export const GRANT_SOURCED_COUNTRIES: ReadonlySet<string> = new Set(['US']);

/**
 * The rails actually deployed, by country. Absent means `held`.
 *
 * A SEPARATE HONESTY NOTE this map cannot express, carried over from the Edge
 * registry: the Stripe integration currently ships a test-mode publishable key,
 * so even the US rail cannot take a real gift today. That is tracked as its own
 * defect. This map reports the rail the code is wired for, not whether the keys
 * are live.
 */
export const EFFECTIVE_RAIL_BY_COUNTRY: Readonly<Record<string, GivingRail>> = Object.freeze({
  US: 'stripe_direct',
});

/**
 * The default country for an organization row that carries neither a resolved
 * jurisdiction nor a country. Matches the read path the jurisdiction migration
 * documents, `coalesce(jurisdiction_code, country, 'US')`, so an existing US
 * workspace resolves correctly without a backfill.
 */
const DEFAULT_COUNTRY_CODE = 'US';

/** Normalize a country code the way the registry does: trimmed, uppercased. */
function normalizeCountryCode(code: string | null | undefined): string {
  return (code ?? '').trim().toUpperCase();
}

/**
 * Resolve the country an organization is governed by. Prefers the stored
 * jurisdiction resolution over the raw country column, and falls back to the US
 * so a row predating the jurisdiction spine keeps behaving exactly as before.
 */
export function resolveCountryCode(org: {
  jurisdiction_code?: string | null;
  country?: string | null;
}): string {
  return (
    normalizeCountryCode(org.jurisdiction_code) ||
    normalizeCountryCode(org.country) ||
    DEFAULT_COUNTRY_CODE
  );
}

/** The giving rail that actually works for this country today. Fails closed. */
export function effectiveRailFor(countryCode: string): GivingRail {
  return EFFECTIVE_RAIL_BY_COUNTRY[normalizeCountryCode(countryCode)] ?? 'held';
}

/** True when a grant scan for this country can return anything at all. */
export function hasGrantSources(countryCode: string): boolean {
  return GRANT_SOURCED_COUNTRIES.has(normalizeCountryCode(countryCode));
}

/**
 * True when the organization can connect a giving rail itself. Only the direct
 * processor rail has a self-serve connect step; a delegated partner rail is the
 * partner's to operate, and a held rail has nothing behind the button.
 */
export function canConnectGivingRail(rail: GivingRail): boolean {
  return rail === 'stripe_direct';
}

/** Resolve every jurisdiction fact for an organization row in one call. */
export function jurisdictionFactsFor(org: {
  jurisdiction_code?: string | null;
  country?: string | null;
}): JurisdictionFacts {
  const countryCode = resolveCountryCode(org);
  return {
    countryCode,
    grantSourcesWired: hasGrantSources(countryCode),
    givingRail: effectiveRailFor(countryCode),
  };
}

/** The US facts, the behavior every existing caller and test assumes. */
export const UNITED_STATES_FACTS: JurisdictionFacts = Object.freeze({
  countryCode: 'US',
  grantSourcesWired: true,
  givingRail: 'stripe_direct' as GivingRail,
});
