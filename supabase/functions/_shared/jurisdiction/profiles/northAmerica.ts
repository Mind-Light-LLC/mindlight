/**
 * North American jurisdiction profiles (Edge / Deno runtime).
 *
 * The two richest profiles in the registry and the two that matter first: the
 * United States because it is the only country the platform has ever actually
 * served, and Canada because it is the first expansion target.
 *
 * CANADA'S RAIL IS DELEGATED ON PURPOSE. CanadaHelps operates as a registered
 * charity that receives the gift and issues the CRA official donation receipt,
 * then disburses to the designated charity. That means the hardest and most
 * liability-carrying piece of Canadian giving, a statutory receipt carrying a
 * Business Number and CRA-prescribed wording, is not ours to build. `rail` is
 * `partner_delegated` and `receipting.issuer` is `partner_rail` to record that
 * decision in the data rather than in a document nobody reads.
 *
 * Both `registry.wired` flags tell the truth as of this commit: the US has a
 * live BMF/ProPublica path, Canada does not have any CRA-backed adapter
 * reachable from the app. `effectiveTier` therefore reports Canada as
 * `attested_workspace` until that adapter lands, which is correct: today a
 * Canadian org can be onboarded by document review, not by registry lookup.
 */

import { jurisdiction, type JurisdictionProfile } from '../jurisdictionTypes.ts';

export const NORTH_AMERICA_JURISDICTIONS: readonly JurisdictionProfile[] = [
  jurisdiction('US', {
    name: 'United States',
    declaredTier: 'full_operations',
    language: 'en-US',
    money: { currency: 'USD', locale: 'en-US' },
    identity: {
      label: 'Employer Identification Number (EIN)',
      shortLabel: 'EIN',
      mask: 'XX-XXXXXXX',
      pattern: '^\\d{9}$',
      helpText: 'Nine digits, shown on your IRS determination letter as XX-XXXXXXX.',
      authority: 'Internal Revenue Service',
    },
    registry: {
      name: 'IRS Business Master File via ProPublica Nonprofit Explorer',
      kind: 'api',
      url: 'https://projects.propublica.org/nonprofits/api/v2',
      wired: true,
    },
    filing: {
      name: 'Form 990',
      authority: 'Internal Revenue Service',
      note: 'Variant depends on gross receipts: 990-N, 990-EZ, or full 990.',
    },
    rail: 'stripe_direct',
    receipting: {
      issuer: 'organization',
      instrument: 'written acknowledgment',
      note: 'The organization issues its own acknowledgment. A contemporaneous written acknowledgment is required for any single contribution of 250 dollars or more.',
    },
    comms: {
      regime: 'us_can_spam',
      law: 'CAN-SPAM',
      model: 'opt_out',
      impliedConsentMonths: null,
      inquiryConsentMonths: null,
      unsubscribeHonorDays: 10,
      requiresPhysicalAddress: true,
      note: 'Commercial email may be sent without prior consent, but every message needs a working opt-out and a valid physical postal address, and a withdrawal must be honored within 10 business days.',
    },
    grants: {
      wired: true,
      portals: ['Grants.gov', 'Simpler.Grants.gov', 'State grant portals'],
      note: 'Federal plus six state portals are in the live source registry.',
    },
    addressFormat: '{street}, {city}, {state} {zip}',
    timezone: 'America/New_York',
  }),

  jurisdiction('CA', {
    name: 'Canada',
    declaredTier: 'verified_giving',
    language: 'en-CA',
    money: { currency: 'CAD', locale: 'en-CA' },
    identity: {
      label: 'CRA Business Number (BN/RR)',
      shortLabel: 'BN',
      mask: 'XXXXXXXXX RR XXXX',
      pattern: '^\\d{9}RR\\d{4}$',
      helpText:
        'Fifteen characters: your nine-digit Business Number, then the RR program identifier, then the four-digit reference number.',
      authority: 'Canada Revenue Agency',
    },
    registry: {
      /*
       * The register's own name, and only that. This field used to read
       * "CRA Charities Listing (CanadaHelps Charities API is the intended
       * adapter)", carrying a roadmap note inside a proper noun. That was
       * harmless while `registry.name` was read only by Phil's grounding, and
       * stopped being harmless when the public profile began printing it: a
       * donor looking at a Canadian charity saw our unbuilt integration plan
       * named three times in its compliance section. Which adapter we intend is
       * already expressed by `wired: false`.
       */
      name: 'CRA Charities Listing',
      kind: 'api',
      url: 'https://apps.cra-arc.gc.ca/ebci/hacc/srch/pub',
      wired: false,
    },
    filing: {
      name: 'T3010 Registered Charity Information Return',
      authority: 'Canada Revenue Agency',
      note: 'Due within six months of the fiscal period end. This is not a Form 990 and shares none of its schedules.',
    },
    rail: 'partner_delegated',
    receipting: {
      issuer: 'partner_rail',
      instrument: 'CRA official donation receipt',
      note: "Where giving runs through a partner rail, the partner is the receipting charity and issues the official donation receipt. Mind Light must not generate one: a CRA receipt requires the issuing charity's own Business Number, prescribed wording, and split receipting of any advantage.",
    },
    comms: {
      regime: 'ca_casl',
      law: 'CASL',
      model: 'opt_in',
      impliedConsentMonths: 24,
      inquiryConsentMonths: 6,
      unsubscribeHonorDays: 10,
      requiresPhysicalAddress: true,
      note: 'A commercial electronic message needs express consent, or implied consent from an existing relationship. Implied consent from a donation or transaction lasts 24 months; from an inquiry, 6 months. Absent either, the message may not be sent.',
    },
    grants: {
      wired: false,
      portals: [
        'Government of Canada Grants and Contributions',
        'Ontario Trillium Foundation',
        'Provincial and community foundation programs',
      ],
      note: 'Canada has no Grants.gov equivalent. Federal, provincial, and foundation funding is fragmented, which is why grant discovery is the strongest Canadian wedge and not a secondary feature.',
    },
    addressFormat: '{street}, {city}, {province} {postal_code}',
    timezone: 'America/Toronto',
  }),
];
