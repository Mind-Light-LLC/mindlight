/**
 * Phil grant lexicon: COMPLIANCE terms (Edge / Deno runtime).
 *
 * Human-curated v1 baseline. Standard grant compliance and administration
 * vocabulary with a plain definition and the canonical phrasing reviewers expect.
 * BASELINE knowledge meant to be extended, not org data; no RLS, never a citation
 * source (it shapes wording only).
 *
 * Deno-clean: plain data only. No imports beyond the local term type. No `any`.
 * No em dashes. Kept well under the modularity cap.
 */

import type { GrantLexiconTerm } from './types.ts';

/** Curated compliance-category lexicon terms. */
export const COMPLIANCE_TERMS: readonly GrantLexiconTerm[] = [
  {
    key: 'period-of-performance',
    term: 'Period of performance',
    definition:
      'The window of time during which grant-funded work may take place and costs may be incurred, defined by a start date and an end date in the award.',
    canonicalPhrasing:
      'All grant-funded activities and costs occur within the stated period of performance.',
    category: 'compliance',
    aliases: ['project period', 'grant period', 'performance period', 'budget period'],
  },
  {
    key: 'reporting-requirements',
    term: 'Reporting requirements',
    definition:
      'The progress and financial reports the funder requires during and after the award, with set formats and deadlines, used to document results and proper use of funds.',
    canonicalPhrasing:
      'We will meet all programmatic and financial reporting requirements on the funder schedule.',
    category: 'compliance',
    aliases: ['reporting', 'progress reports', 'financial reports'],
  },
  {
    key: 'letter-of-support',
    term: 'Letter of support',
    definition:
      'A letter from a partner, stakeholder, or community member endorsing the project and the applicant, used as evidence of buy-in and collaboration.',
    canonicalPhrasing:
      'Letters of support from named partners document community endorsement and committed collaboration.',
    category: 'compliance',
    aliases: ['letters of support', 'support letter', 'endorsement letter'],
  },
  {
    key: 'memorandum-of-understanding',
    term: 'Memorandum of understanding',
    definition:
      'A written agreement between organizations that sets out the roles, responsibilities, and contributions of each partner in a project. Stronger evidence of partnership than a letter of support.',
    canonicalPhrasing:
      'A memorandum of understanding defines each partner role and contribution to the project.',
    category: 'compliance',
    aliases: ['mou', 'memoranda of understanding', 'partnership agreement'],
  },
  {
    key: 'fiscal-sponsor',
    term: 'Fiscal sponsor',
    definition:
      'An established nonprofit that receives and administers grant funds on behalf of a project or group that lacks its own tax-exempt status, taking on the compliance responsibility.',
    canonicalPhrasing:
      'Our fiscal sponsor receives and administers the award and assumes responsibility for grant compliance.',
    category: 'compliance',
    aliases: ['fiscal sponsorship', 'fiscal agent'],
  },
  {
    key: 'assurances',
    term: 'Assurances and certifications',
    definition:
      'Standard statements an applicant signs to confirm it will comply with applicable laws and regulations, such as nondiscrimination and proper financial management, as a condition of the award.',
    canonicalPhrasing:
      'We agree to the required assurances and certifications as a condition of accepting the award.',
    category: 'compliance',
    aliases: ['assurance', 'certifications', 'standard assurances'],
  },
  {
    key: 'eligibility',
    term: 'Eligibility',
    definition:
      'The conditions an applicant or project must meet to apply, such as organization type, tax status, geography, or population served. Failing an eligibility requirement disqualifies the application.',
    canonicalPhrasing: 'We meet every stated eligibility requirement for this opportunity.',
    category: 'compliance',
    aliases: ['eligible applicant', 'eligibility criteria'],
  },
  {
    key: 'organizational-capacity',
    term: 'Organizational capacity',
    definition:
      'The applicant demonstrated ability to carry out the project: relevant experience, qualified staff, sound financial systems, and a track record of managing similar work.',
    canonicalPhrasing:
      'Our organizational capacity is shown through relevant experience, qualified staff, and sound financial systems.',
    category: 'compliance',
    aliases: ['capacity', 'institutional capacity', 'org capacity'],
  },
  {
    key: 'single-audit',
    term: 'Single audit',
    definition:
      'An organization-wide audit required of entities that spend at or above a federal threshold of federal funds in a year, covering both financial statements and compliance with award requirements.',
    canonicalPhrasing:
      'We complete a single audit when federal expenditures meet the applicable threshold and address any findings.',
    category: 'compliance',
    aliases: ['a-133 audit', 'uniform guidance audit', 'omb single audit'],
  },
  {
    key: 'allowable-activities',
    term: 'Allowable activities',
    definition:
      'The activities the funder permits the grant to support, as defined in the program rules. Activities outside the approved scope cannot be charged to the grant.',
    canonicalPhrasing:
      'All proposed activities fall within the allowable activities defined for this program.',
    category: 'compliance',
    aliases: ['allowable activity', 'eligible activities', 'scope of work'],
  },
  {
    key: 'subaward',
    term: 'Subaward',
    definition:
      'A portion of the grant passed to another organization (a subrecipient) to carry out part of the project. The lead applicant remains responsible for the subrecipient compliance.',
    canonicalPhrasing:
      'Subawards to named partners are budgeted with defined scopes, and we will monitor each subrecipient for compliance.',
    category: 'compliance',
    aliases: ['sub-award', 'subrecipient', 'pass-through funds'],
  },
];
