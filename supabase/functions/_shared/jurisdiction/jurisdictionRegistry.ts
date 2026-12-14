/**
 * The jurisdiction registry (Edge / Deno runtime).
 *
 * Assembles the per-region profiles into one ordered list and exposes the
 * lookups the rest of the platform needs. This is the promotion of
 * `scripts/config/country_registry.py` from a Python script nothing imports
 * into production data the app can actually read.
 *
 * RESOLUTION NEVER FAILS. `resolveJurisdiction` always returns a usable profile.
 * A country we have never heard of gets a synthesized tier-4 profile with the
 * most conservative posture available, because the alternative, throwing at
 * workspace creation, is how a signup form ends up with a 9-digit EIN wall in
 * front of the entire world.
 *
 * WHERE THE RAIL LIVES. Whether a giving rail is actually usable is a DEPLOYMENT
 * fact, not a country fact: it depends on how the processor is configured and
 * which partner adapters are wired. So `rail` on the profile states the intent
 * and `effectiveRail()` here states today's reality. Keeping those separate is
 * what stops the registry from quietly claiming a capability nothing answers.
 *
 * Pure data plus pure lookups. No I/O. No `any`.
 */

import {
  jurisdiction,
  effectiveTier,
  type GivingRail,
  type JurisdictionProfile,
  type JurisdictionTier,
} from './jurisdictionTypes.ts';
import { isoMoneyForCountry } from './iso4217.ts';
import { NORTH_AMERICA_JURISDICTIONS } from './profiles/northAmerica.ts';
import { EMEA_JURISDICTIONS } from './profiles/emea.ts';
import { APAC_JURISDICTIONS } from './profiles/apac.ts';
import { LATIN_AMERICA_JURISDICTIONS } from './profiles/latinAmerica.ts';

/** Every country in the registry, richest-first then by region. */
export const JURISDICTION_PROFILES: readonly JurisdictionProfile[] = Object.freeze([
  ...NORTH_AMERICA_JURISDICTIONS,
  ...EMEA_JURISDICTIONS,
  ...APAC_JURISDICTIONS,
  ...LATIN_AMERICA_JURISDICTIONS,
]);

const BY_CODE: ReadonlyMap<string, JurisdictionProfile> = new Map(
  JURISDICTION_PROFILES.map((entry) => [entry.code, entry]),
);

/**
 * Countries whose giving rail is actually usable in the deployed system.
 *
 * DEPLOYMENT FACT, NOT A COUNTRY FACT. This is deliberately small and
 * deliberately here rather than on the profiles: it tracks what the processor
 * and partner adapters can do right now.
 *
 * A SEPARATE HONESTY NOTE that this set cannot express: the Stripe integration
 * currently ships a test-mode publishable key, so even the US rail cannot take a
 * real gift today. That is tracked as its own defect. `effectiveRail` reports
 * the rail the code is wired for, not whether the keys are live.
 */
const RAIL_ENABLED_COUNTRIES: ReadonlySet<string> = new Set(['US']);

/** The profile version stamped on org rows, so a stored resolution is auditable. */
export const JURISDICTION_PROFILE_VERSION = '1.0.0' as const;

/**
 * A conservative profile for a country the registry does not cover.
 *
 * Every field fails closed: attested identity, no rail, consent required before
 * any send. The organization still gets a workspace, which is the whole point of
 * the fourth tier.
 */
export function synthesizeUnknownJurisdiction(code: string): JurisdictionProfile {
  const normalized = (code ?? '').trim().toUpperCase() || 'ZZ';
  const money = isoMoneyForCountry(normalized) ?? { currency: 'XXX', locale: 'en' };
  return jurisdiction(normalized, {
    name: `Unrecognized jurisdiction (${normalized})`,
    declaredTier: 'attested_workspace',
    language: 'en',
    money,
    identity: {
      label: 'Registration or tax identification number',
      shortLabel: 'Registration No.',
      mask: null,
      pattern: '^[A-Z0-9./-]{4,40}$',
      helpText:
        'Enter the registration or tax number your national authority issued to your organization. We will verify it by document review.',
      authority: 'National registration authority',
    },
    registry: { name: 'Not established', kind: 'none', url: null, wired: false },
    filing: null,
    rail: 'held',
    receipting: {
      issuer: 'none',
      instrument: null,
      note: 'No receipting mechanic is modelled for this jurisdiction.',
    },
    comms: {
      regime: 'unresearched',
      law: 'Not yet modelled',
      model: 'opt_in',
      impliedConsentMonths: null,
      inquiryConsentMonths: null,
      unsubscribeHonorDays: 10,
      requiresPhysicalAddress: true,
      note: "We have not modelled this jurisdiction's electronic marketing rules, so every send requires consent on file. This fails closed on purpose.",
    },
    grants: {
      wired: false,
      portals: [],
      note: 'No grant source is in the live registry for this country.',
    },
    addressFormat: '{street}, {city}, {region} {postal_code}',
    timezone: 'UTC',
  });
}

/**
 * Resolve a country code to its profile. Always returns something usable.
 * Pass the ISO 3166-1 alpha-2 code; case and surrounding space are tolerated.
 */
export function resolveJurisdiction(code: string | null | undefined): JurisdictionProfile {
  const normalized = (code ?? '').trim().toUpperCase();
  if (normalized.length === 0) return BY_CODE.get('US') ?? synthesizeUnknownJurisdiction('US');
  return BY_CODE.get(normalized) ?? synthesizeUnknownJurisdiction(normalized);
}

/** True when the registry has a real profile for this code. */
export function isKnownJurisdiction(code: string | null | undefined): boolean {
  return BY_CODE.has((code ?? '').trim().toUpperCase());
}

/** Every code in the registry, for tests and for a country picker. */
export function listJurisdictionCodes(): readonly string[] {
  return JURISDICTION_PROFILES.map((entry) => entry.code);
}

/** Profiles at a given declared tier. */
export function listByDeclaredTier(tier: JurisdictionTier): readonly JurisdictionProfile[] {
  return JURISDICTION_PROFILES.filter((entry) => entry.declaredTier === tier);
}

/**
 * The giving rail that actually works for this profile today. Downgrades any
 * declared rail to `held` for a country whose rail is not deployed.
 */
export function effectiveRail(profile: JurisdictionProfile): GivingRail {
  if (profile.rail === 'held') return 'held';
  return RAIL_ENABLED_COUNTRIES.has(profile.code) ? profile.rail : 'held';
}

/**
 * The resolution stamped onto the org row at workspace creation.
 *
 * Only the load-bearing DECISIONS are stored. Currency, identity mask, filing
 * name and grant sources stay derived from the registry at read time, so
 * improving a profile improves every existing workspace instead of leaving a
 * fleet of stale snapshots behind. What is stored is what must not drift: which
 * jurisdiction the org was admitted under, what tier it got, who holds the rail,
 * and which comms regime governed it, plus the version that decided all four.
 */
export interface JurisdictionResolution {
  readonly jurisdiction_code: string;
  readonly jurisdiction_tier: JurisdictionTier;
  readonly giving_rail: GivingRail;
  readonly consent_regime: string;
  readonly jurisdiction_profile_version: string;
}

/** Build the stampable resolution for a country code. */
export function buildJurisdictionResolution(
  code: string | null | undefined,
): JurisdictionResolution {
  const profile = resolveJurisdiction(code);
  return {
    jurisdiction_code: profile.code,
    jurisdiction_tier: effectiveTier(profile),
    giving_rail: effectiveRail(profile),
    consent_regime: profile.comms.regime,
    jurisdiction_profile_version: JURISDICTION_PROFILE_VERSION,
  };
}

/** Duplicate country codes. Empty in a healthy registry; asserted by test. */
export function findDuplicateJurisdictionCodes(): readonly string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const entry of JURISDICTION_PROFILES) {
    if (seen.has(entry.code)) duplicates.add(entry.code);
    seen.add(entry.code);
  }
  return [...duplicates];
}

/**
 * Profiles whose declared tier overstates what the code can deliver. NOT an
 * error: this is the roadmap, and the test asserts the list is explicit rather
 * than empty, so a wired adapter has to update its profile to graduate.
 */
export function listAspirationalJurisdictions(): readonly string[] {
  return JURISDICTION_PROFILES.filter((entry) => effectiveTier(entry) !== entry.declaredTier).map(
    (entry) => entry.code,
  );
}
