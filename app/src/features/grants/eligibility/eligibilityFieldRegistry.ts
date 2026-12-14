import type { DecisionStatus } from '@api';

/**
 * The eligibility FIELD REGISTRY: a controlled, code-only map from known
 * eligibility-criterion phrasings to the concrete org-profile fields a
 * deterministic check may consult, plus a pure predicate that returns a definite
 * `pass | fail` only when the org data clearly answers the criterion, else the
 * honest `needs_review`.
 *
 * This module is PURE: no LLM, no IO, no `any`, no em dashes. It never fabricates
 * a verdict. Where a criterion carries a numeric threshold the parser did not
 * structure (an operating-budget floor, a minimum number of years, an award cap
 * against a requested amount), the predicate returns `needs_review` rather than
 * parsing free text into a false pass or fail. The registry is code, not data;
 * extend it here rather than in a table.
 */

/**
 * The org fields a deterministic check may consult. Built from data already
 * loaded into NonprofitContext plus the application row.
 */
export interface OrgProfileSnapshot {
  /** nonprofits.irs_subsection (e.g. '501c3'); null when unknown. */
  irsSubsection: string | null;
  /** nonprofits.irs_classification; null when unknown. */
  irsClassification: string | null;
  /** Resolved ISO 3166 alpha-2 home country. */
  country: string;
  /** nonprofits.registered_jurisdictions; [] when none. */
  registeredJurisdictions: readonly string[];
  /** nonprofits.annual_revenue; null when unknown. */
  annualRevenue: number | null;
  /** nonprofits.founded_year; null when unknown. */
  foundedYear: number | null;
  /** Application-level requested amount when present; null otherwise. */
  requestedAmount: number | null;
}

/** Stable ids referenced by field_refs and surfaced in missing-data questions. */
export type OrgFieldId =
  | 'irs_subsection'
  | 'registered_jurisdictions'
  | 'country'
  | 'annual_revenue'
  | 'founded_year'
  | 'requested_amount';

/** Human labels for the org field ids, surfaced in missing-data questions. */
export const ORG_FIELD_LABELS: Record<OrgFieldId, string> = {
  irs_subsection: 'IRS tax-exempt subsection',
  registered_jurisdictions: 'Registered jurisdictions',
  country: 'Home country',
  annual_revenue: 'Annual revenue',
  founded_year: 'Year founded',
  requested_amount: 'Requested amount',
};

/** The verdict a predicate returns: a definite status plus a plain reason. */
export interface RegistryVerdict {
  status: DecisionStatus;
  reason: string;
}

export interface FieldRegistryEntry {
  /** Stable rule id (also the decision source_record_id). */
  id: string;
  /** Case-insensitive matcher against the criterion label. */
  match: (criterionLabel: string) => boolean;
  /** Org field ids this rule consults (persisted as field_refs). */
  fieldRefs: readonly OrgFieldId[];
  /** Plain-language question shown when the rule cannot resolve. */
  missingDataQuestion: string;
  /** Pure predicate: definite verdict only when data clearly answers. */
  evaluate: (profile: OrgProfileSnapshot) => RegistryVerdict;
}

/** Case-insensitive substring test against the criterion label. */
function includesAny(label: string, needles: readonly string[]): boolean {
  const lower = label.toLowerCase();
  return needles.some((needle) => lower.includes(needle));
}

/** Normalize an IRS subsection value to a comparable, punctuation-free token. */
function normalizeSubsection(value: string | null): string {
  return (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

const TAX_EXEMPT_ENTRY: FieldRegistryEntry = {
  id: 'tax_exempt_501c3',
  match: (label) =>
    includesAny(label, ['501(c)(3)', '501c3', '501 c 3', 'tax-exempt', 'tax exempt']),
  fieldRefs: ['irs_subsection'],
  missingDataQuestion: "What is the organization's IRS tax-exempt subsection (for example 501c3)?",
  evaluate: (profile) => {
    const subsection = normalizeSubsection(profile.irsSubsection);
    if (subsection.length === 0) {
      return { status: 'needs_review', reason: 'IRS subsection is not on file.' };
    }
    if (subsection.includes('501c3')) {
      return {
        status: 'pass',
        reason: 'Organization is a registered 501(c)(3) per its IRS subsection.',
      };
    }
    return {
      status: 'fail',
      reason: `Organization IRS subsection is ${profile.irsSubsection ?? 'unknown'}, not 501(c)(3).`,
    };
  },
};

const GEOGRAPHY_ENTRY: FieldRegistryEntry = {
  id: 'service_geography',
  match: (label) =>
    includesAny(label, ['operate in', 'located in', 'jurisdiction', 'geograph', 'service area']),
  fieldRefs: ['registered_jurisdictions', 'country'],
  missingDataQuestion: 'Which jurisdictions is the organization registered to operate in?',
  evaluate: (profile) => {
    if (profile.registeredJurisdictions.length === 0) {
      return {
        status: 'needs_review',
        reason: 'No registered jurisdictions are on file to check against this requirement.',
      };
    }
    // The specific jurisdiction phrase is not structured by the parser, so a
    // definite match cannot be asserted from free text; stay honest.
    return {
      status: 'needs_review',
      reason:
        'Registered jurisdictions are on file, but the required area is not structured for an automatic check.',
    };
  },
};

const ORG_AGE_ENTRY: FieldRegistryEntry = {
  id: 'organization_age',
  match: (label) =>
    includesAny(label, [
      'years of operation',
      'operating history',
      'years in operation',
      'org age',
      'minimum age',
    ]),
  fieldRefs: ['founded_year'],
  missingDataQuestion: 'What year was the organization founded?',
  evaluate: (profile) => {
    if (profile.foundedYear === null) {
      return { status: 'needs_review', reason: 'Year founded is not on file.' };
    }
    // The minimum-years threshold is embedded in prose the parser did not
    // structure, so the age comparison cannot be made deterministically.
    return {
      status: 'needs_review',
      reason:
        'Year founded is on file, but the required minimum years is not structured for an automatic check.',
    };
  },
};

const OPERATING_BUDGET_ENTRY: FieldRegistryEntry = {
  id: 'operating_budget',
  match: (label) =>
    includesAny(label, [
      'operating budget',
      'annual budget',
      'annual revenue',
      'budget size',
      'revenue threshold',
    ]),
  fieldRefs: ['annual_revenue'],
  missingDataQuestion: "What is the organization's annual revenue or operating budget?",
  evaluate: (profile) => {
    if (profile.annualRevenue === null) {
      return { status: 'needs_review', reason: 'Annual revenue is not on file.' };
    }
    // The budget threshold is embedded in prose the parser did not structure, so
    // the comparison cannot be made deterministically.
    return {
      status: 'needs_review',
      reason:
        'Annual revenue is on file, but the required threshold is not structured for an automatic check.',
    };
  },
};

const REQUESTED_AMOUNT_ENTRY: FieldRegistryEntry = {
  id: 'requested_amount_vs_cap',
  match: (label) =>
    includesAny(label, [
      'award cap',
      'maximum award',
      'funding limit',
      'requested amount',
      'award ceiling',
    ]),
  fieldRefs: ['requested_amount'],
  missingDataQuestion: 'What amount is the organization requesting for this grant?',
  evaluate: (profile) => {
    if (profile.requestedAmount === null) {
      return { status: 'needs_review', reason: 'Requested amount is not on file.' };
    }
    // The award cap is not structured by the parser, so the comparison cannot be
    // made deterministically.
    return {
      status: 'needs_review',
      reason:
        'Requested amount is on file, but the award cap is not structured for an automatic check.',
    };
  },
};

/** The controlled registry list, in evaluation order. Extend here. */
export const ELIGIBILITY_FIELD_REGISTRY: readonly FieldRegistryEntry[] = [
  TAX_EXEMPT_ENTRY,
  GEOGRAPHY_ENTRY,
  ORG_AGE_ENTRY,
  OPERATING_BUDGET_ENTRY,
  REQUESTED_AMOUNT_ENTRY,
];

/** First registry entry whose matcher hits the label, or null. */
export function matchRegistryEntry(criterionLabel: string): FieldRegistryEntry | null {
  for (const entry of ELIGIBILITY_FIELD_REGISTRY) {
    if (entry.match(criterionLabel)) return entry;
  }
  return null;
}
