/**
 * Organization entity — the root of every nonprofit's state.
 *
 * Unifies: phil-v2/snapshot.ts `NonprofitSnapshot`, buildOrgContextPack
 * `nonprofitSummary`, public-org-context `nonprofit`, and the `nonprofits`
 * table shape in src/api/domains/nonprofits.ts.
 */

import type { BaseEntity, EntityId, ISODate, MonetaryAmount } from './types.ts';
import type { Place } from './place.ts';
import type {
  DatedCountFact,
  DatedMoneyFact,
  IcnpoCode,
  InceptionDateFact,
  LegalFormCode,
  OrgInstanceKind,
  SocialPlatform,
  TaxStatusCode,
  TenureFact,
} from './wikidataNonprofitModel.ts';

/** Plan tiers as defined in tier-limits.manifest.json. */
export type PlanType = 'free' | 'plus' | 'pro' | 'verified' | string;

export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'canceled' | string;

/**
 * Geographic coordinates for map placement.
 */
export type GeoLocation = {
  latitude: number;
  longitude: number;
};

/**
 * Organization — the canonical nonprofit entity.
 *
 * All fields are present but nullable where the org hasn't populated them.
 * Every snapshot builder's output is a strict subset (projection) of this shape.
 */
export type Organization = BaseEntity & {
  /** Display name. Always present (fallback: "This nonprofit"). */
  name: string;

  /**
   * The org's statutory registration identifier.
   *
   * Named `ein` for history, but it is NOT an EIN for a non-US organization: a
   * Canadian charity's value here is a CRA Business Number, a UK charity's is a
   * Charity Commission number. Read `jurisdictionCode` before naming it to a user.
   * The jurisdiction registry owns the correct label per country
   * (`_shared/jurisdiction`).
   */
  ein: string | null;

  /**
   * ISO 3166-1 alpha-2 for the org's jurisdiction, resolved at workspace creation.
   *
   * Optional so every existing snapshot builder keeps compiling. Absent or null
   * means "not resolved", which callers treat as the United States, since the
   * entire pre-spine fleet is US registered.
   */
  jurisdictionCode?: string | null;

  /**
   * The org row's `state`: the ISO 3166-2 subdivision the nested jurisdiction
   * pack is keyed on (`US` plus `CA` is `US-CA`). Null when unknown.
   */
  subdivisionCode?: string | null;

  /** Primary mission statement. */
  mission: string | null;

  /** Short tagline / elevator pitch. */
  tagline: string | null;

  /** Detailed description of the organization's work. */
  description: string | null;

  /** The core problem/issue the org addresses. */
  issue: string | null;

  /** The org's proposed solution to that issue. */
  solution: string | null;

  /** NTEE or custom category classification. */
  category: string | null;

  /** Human-readable location (city, state or full address). */
  location: string | null;

  /** Structured geo for map placement (Discovery Map). */
  geo: GeoLocation | null;

  /**
   * Where the organization says it works, as Places (ISO-3 countries or OCHA
   * p-codes). This is the organization's own declaration, never inferred from
   * its address: an org with only an address has `geo` and an empty list here,
   * and the map draws it as a pin, not a footprint. Optional so every existing
   * snapshot builder keeps compiling; absent reads as "not declared".
   */
  serviceAreas?: Place[];

  /** Public website URL. */
  websiteUrl: string | null;

  /** Current plan tier. */
  planType: PlanType | null;

  /** Subscription billing status. */
  subscriptionStatus: SubscriptionStatus | null;

  /** Whether public-facing context is enabled for Discovery Map. */
  publicContextEnabled: boolean;

  /** Operating budget (annual, USD). */
  annualBudget: MonetaryAmount | null;

  /** Fiscal year end date (MM-DD pattern or ISO date). */
  fiscalYearEnd: ISODate | null;

  /** Year the organization was founded. */
  foundedYear: number | null;

  /** Data quality score for prioritization (0-100). */
  qualityScore: number | null;

  /** Whether this org is marked as priority (editorial/manual). */
  isPriority: boolean;

  /** Current lifecycle status. */
  status: 'active' | 'inactive' | 'pending' | string;

  /** Wikidata P31 org classification (nonprofit, foundation, fiscal sponsor, chapter). */
  instanceKind?: OrgInstanceKind;

  /** Universal 12-group ICNPO sector code (P452, Q124022726). */
  icnpoSector?: IcnpoCode | null;

  /** US IRS NTEE classification code (P6733). */
  nteeCode?: string | null;

  /** Declared fields of work or cause tags (P101). */
  fieldsOfWork?: string[];

  /** Statutory corporate legal form code (P1454), distinct from tax status. */
  legalForm?: LegalFormCode | null;

  /** Tax-exempt status codes (P13210, e.g. US:501c3, US-CA:ftb_23701d). */
  taxStatuses?: TaxStatusCode[];

  /** Jurisdiction of incorporation/formation (e.g. "US-CA"). */
  formationJurisdiction?: string | null;

  /** Precision-preserving founding/inception date (P571). */
  inceptionDate?: InceptionDateFact | null;

  /** Linked Wikidata item QID when reconciled (e.g. "Q12345"). */
  wikidataQid?: string | null;

  /** Named founders (P112). */
  founders?: string[];

  /** Dated leadership tenures for chairpersons (P488) and chief executives (P169). */
  leadershipTenures?: TenureFact[];

  /** Dated financial metric series keyed by fact base key (P2139/P6589/P2403/P8093). */
  annualFinancialSeries?: Record<string, DatedMoneyFact[]>;

  /** Dated organizational scale series keyed by fact base key (P1128/P2124/P6125). */
  annualScaleSeries?: Record<string, DatedCountFact[]>;

  /** Normalized social media accounts keyed by platform. */
  socialAccounts?: Partial<Record<SocialPlatform, { identifier: string; url: string }>>;
};

/**
 * Minimal identity projection — what phil-v2/snapshot.ts currently produces.
 * Consumers that only need the org's identity can use this lighter type.
 */
export type OrganizationIdentity = Pick<
  Organization,
  | 'id'
  | 'name'
  | 'ein'
  | 'mission'
  | 'tagline'
  | 'location'
  | 'planType'
  | 'subscriptionStatus'
  | 'websiteUrl'
>;

/**
 * Public-safe projection — what public-org-context exposes anonymously.
 * Never includes plan/subscription details.
 */
export type OrganizationPublicProfile = Pick<
  Organization,
  'id' | 'name' | 'ein' | 'mission' | 'category' | 'location' | 'geo'
>;

/**
 * Settings/flags derived from the organization state.
 * Used by context builders to signal what's populated.
 */
export type OrganizationFlags = {
  hasMission: boolean;
  hasEin: boolean;
  hasGeo: boolean;
  hasWebsite: boolean;
  publicContextEnabled: boolean;
};

/** Derive flags from an Organization. */
export function deriveOrganizationFlags(org: Organization): OrganizationFlags {
  return {
    hasMission: Boolean(org.mission && org.mission.trim().length > 0),
    hasEin: Boolean(org.ein && org.ein.trim().length > 0),
    hasGeo: org.geo !== null,
    hasWebsite: Boolean(org.websiteUrl && org.websiteUrl.trim().length > 0),
    publicContextEnabled: org.publicContextEnabled,
  };
}

/**
 * Type guard: is a value a valid EntityId referencing an org?
 * (Structural only — does not hit the database.)
 */
export function isOrganizationId(value: unknown): value is EntityId {
  return typeof value === 'string' && value.length > 0 && value.length <= 64;
}
