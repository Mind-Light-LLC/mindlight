/**
 * Jurisdiction profile record types (Edge / Deno runtime).
 *
 * One record per country we are willing to onboard a nonprofit from. The
 * profile is resolved ONCE at workspace creation and the load-bearing decisions
 * are stamped on the org row, so a workspace's regulatory posture is a stored
 * fact rather than something every call site re-derives from `country === 'US'`.
 *
 * WHY THIS EXISTS. The identity wall was duplicated across roughly eight call
 * sites as a literal 9-digit EIN check, the donation currency threw on anything
 * but `usd`, and Phil's system prompt said `EIN:` to every organization on
 * earth. None of those were decisions; they were defaults that hardened because
 * nothing carried the country. This registry is the thing that carries it.
 *
 * TWO-TIER HONESTY, the invariant that keeps this from becoming aspirational.
 * `declaredTier` is the product's intent for a country. `effectiveTier()` is
 * what the code can actually deliver today, derived from whether the registry
 * adapter and the giving rail are WIRED. A profile may declare
 * `verified_giving` for Canada while its effective tier is `attested_workspace`
 * because no CRA-backed adapter is reachable from the app yet. Consumers read
 * the effective tier. Tests assert the two never silently converge.
 *
 * This mirrors the posture of `_shared/platform/surfaceTypes.ts`: declaring a
 * capability no executor answers is the failure mode the registry exists to end.
 *
 * Pure types and constants. No I/O, no provider, no DB. No `any`.
 */

/**
 * How much of the platform a country's nonprofits can actually use.
 * Every country lands somewhere. Nobody hits a wall.
 */
export type JurisdictionTier =
  /** Registry-verified identity, our own giving rail, grant sources wired. */
  | 'full_operations'
  /** Registry-verified identity, giving through a rail we support. */
  | 'verified_giving'
  /** Registry-verified identity, money rails deliberately held. */
  | 'verified_workspace'
  /** No machine-readable registry. Identity by document review and attestation. */
  | 'attested_workspace';

/** Who takes the gift and therefore who carries receipting liability. */
export type GivingRail =
  /** We are the merchant of record through our own processor. */
  | 'stripe_direct'
  /** A local partner receives the gift and issues the statutory receipt. */
  | 'partner_delegated'
  /** No rail enabled. The org may record gifts it collected elsewhere. */
  | 'held';

/** The statute that governs sending on the organization's behalf. */
export type ConsentRegime =
  | 'us_can_spam'
  | 'ca_casl'
  | 'uk_gdpr_pecr'
  | 'eu_gdpr'
  | 'au_spam_act'
  /** Honest default: we have not researched this jurisdiction's regime. */
  | 'unresearched';

/** Consent posture. Opt-in regimes forbid the send absent a positive record. */
export type ConsentModel = 'opt_in' | 'opt_out';

/** Where a country's nonprofits can be looked up, and whether we can reach it. */
export interface RegistrySource {
  readonly name: string;
  readonly kind: 'api' | 'portal_scraper' | 'csv_download' | 'web_discovery' | 'none';
  readonly url: string | null;
  /**
   * TRUE only when an adapter reachable from the app (Edge function or api/)
   * can query this source today. Python under `scripts/` does NOT count.
   * This is the field that keeps `effectiveTier` honest.
   */
  readonly wired: boolean;
}

/** The organization's statutory identifier, rendered the way its country names it. */
export interface IdentityField {
  /** Full label for a form field. "Employer Identification Number (EIN)". */
  readonly label: string;
  /** Compact label for dense UI and for Phil's prose. "EIN", "BN", "Charity No.". */
  readonly shortLabel: string;
  /** Display mask, or null where the country has no conventional grouping. */
  readonly mask: string | null;
  /** Regex SOURCE (not a literal) matched against the digits-and-letters form. */
  readonly pattern: string;
  /** One sentence telling the user where to find it. */
  readonly helpText: string;
  /** The body that issues it. Used in trust copy and in Phil's grounding. */
  readonly authority: string;
}

/** The annual return a nonprofit in this country actually files. */
export interface FilingInstrument {
  /** "Form 990", "T3010", "Annual Return", "AIS". */
  readonly name: string;
  readonly authority: string;
  readonly note: string | null;
}

/** Currency and locale for every figure shown to this organization. */
export interface MoneyFormat {
  /** ISO 4217. */
  readonly currency: string;
  /** BCP 47, for Intl.NumberFormat. */
  readonly locale: string;
}

/** The comms statute, with the numbers the consent engine needs to do arithmetic. */
export interface CommsRegime {
  readonly regime: ConsentRegime;
  /** Short name a human recognizes. "CASL", "CAN-SPAM". */
  readonly law: string;
  readonly model: ConsentModel;
  /**
   * Months an implied consent survives after a transaction or donation.
   * Null where the regime has no implied-consent doctrine.
   */
  readonly impliedConsentMonths: number | null;
  /** Months an implied consent survives after an inquiry. Null where N/A. */
  readonly inquiryConsentMonths: number | null;
  /** Days to honor a withdrawal of consent. */
  readonly unsubscribeHonorDays: number;
  /** Whether a commercial message must carry a physical mailing address. */
  readonly requiresPhysicalAddress: boolean;
  /** One sentence Phil can say about what this regime requires. */
  readonly note: string;
}

/** Who issues the tax receipt, and under what instrument. */
export interface ReceiptingPosture {
  readonly issuer: 'organization' | 'partner_rail' | 'none';
  /** "CRA official donation receipt", "written acknowledgment". Null when none. */
  readonly instrument: string | null;
  readonly note: string;
}

/** Grant discovery coverage for the country. */
export interface GrantSourcing {
  /** TRUE only when at least one source for this country is in the live registry. */
  readonly wired: boolean;
  /** Named portals, for the roadmap and for honest "not yet" copy. */
  readonly portals: readonly string[];
  readonly note: string;
}

/** One country's complete regulatory posture. */
export interface JurisdictionProfile {
  /** ISO 3166-1 alpha-2, uppercase. */
  readonly code: string;
  readonly name: string;
  /** Product intent. Read `effectiveTier(profile)` for what actually works. */
  readonly declaredTier: JurisdictionTier;
  /** Primary BCP 47 language tag for the country's nonprofit sector. */
  readonly language: string;
  readonly money: MoneyFormat;
  readonly identity: IdentityField;
  readonly registry: RegistrySource;
  /** Null where we have not established what the country's annual return is. */
  readonly filing: FilingInstrument | null;
  readonly rail: GivingRail;
  readonly receipting: ReceiptingPosture;
  readonly comms: CommsRegime;
  readonly grants: GrantSourcing;
  /** Interpolation template for a postal address. */
  readonly addressFormat: string;
  /** IANA timezone for the country's principal jurisdiction. */
  readonly timezone: string;
}

/** Fields a profile author must supply. Everything else has an honest default. */
export type JurisdictionInput = Omit<JurisdictionProfile, 'code'>;

/**
 * Build one profile. Freezes the record so a consumer cannot mutate shared
 * registry state, mirroring the `surface()` factory in the platform registry.
 */
export function jurisdiction(code: string, input: JurisdictionInput): JurisdictionProfile {
  return Object.freeze({ code: code.toUpperCase(), ...input });
}

/**
 * The regime used when a country is not in the registry at all. Deliberately
 * the most conservative posture available: identity by attestation, no rail,
 * and opt-in comms, because assuming opt-out for an unresearched jurisdiction
 * is how a platform ships a violation.
 */
export const UNKNOWN_JURISDICTION_DEFAULTS = Object.freeze({
  declaredTier: 'attested_workspace' as JurisdictionTier,
  rail: 'held' as GivingRail,
  commsModel: 'opt_in' as ConsentModel,
});

/**
 * What the platform can actually deliver for this profile today.
 *
 * Downgrades in two independent steps, because they fail independently:
 *   1. identity: an unwired registry cannot verify anyone, so any tier that
 *      claims verification collapses to `attested_workspace`.
 *   2. giving: `stripe_direct` is only real where the processor is configured
 *      for the country, and `partner_delegated` is only real once the partner
 *      adapter is wired. Neither is expressed here; both are read from the
 *      profile's own `wired` flags by the caller that owns the rail.
 */
export function effectiveTier(profile: JurisdictionProfile): JurisdictionTier {
  if (!profile.registry.wired) return 'attested_workspace';
  if (profile.declaredTier === 'full_operations' && !profile.grants.wired) {
    return 'verified_giving';
  }
  return profile.declaredTier;
}

/** True when the declared posture overstates what the code can do today. */
export function isTierAspirational(profile: JurisdictionProfile): boolean {
  return effectiveTier(profile) !== profile.declaredTier;
}

/** Validate a registration identifier against its country's pattern. */
export function matchesIdentityPattern(profile: JurisdictionProfile, raw: string): boolean {
  const candidate = (raw ?? '').replace(/[\s-]/g, '').toUpperCase();
  if (candidate.length === 0) return false;
  return new RegExp(profile.identity.pattern).test(candidate);
}
