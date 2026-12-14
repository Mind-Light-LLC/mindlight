/**
 * @module features/design-partner/designPartnerContent
 *
 * All copy and option lists for the design partner page, kept out of the
 * components so the pitch can be edited without touching layout.
 *
 * Audience: a development or advancement lead at a larger organisation, usually
 * arriving from a direct link after a conversation. They already have a system
 * of record. The page never asks them to replace it.
 *
 * House rules that apply here: no em dashes in this file, never market "CRM",
 * say "finances" not "money", mindlight.studio only.
 */
import type { DesignPartnerTerm } from '@api';

/**
 * The term an applicant picked on the pricing cards. Aliased from the write
 * path's type on purpose: the ids are written to a checked column, so a second
 * hand-maintained union here would be free to drift out of sync with the
 * constraint and fail only at insert time.
 */
export type DesignPartnerTermId = DesignPartnerTerm;

export interface DesignPartnerTermOption {
  id: DesignPartnerTermId;
  total: string;
  unit: string;
  monthly: string;
}

/**
 * The two terms, selectable on the page so the application arrives already
 * carrying which one they want. Editing a number here changes the page and the
 * value written with the application; there is no second copy.
 */
export const TERM_OPTIONS: ReadonlyArray<DesignPartnerTermOption> = [
  { id: 'six_month', total: '$3,000', unit: 'for six months', monthly: '$500 a month' },
  { id: 'twelve_month', total: '$4,800', unit: 'for twelve months', monthly: '$400 a month' },
];

/** Kept for callers that only want the headline figures. */
export const TERMS = {
  sixMonth: TERM_OPTIONS[0].total,
  sixMonthUnit: TERM_OPTIONS[0].unit,
  twelveMonth: TERM_OPTIONS[1].total,
  twelveMonthUnit: TERM_OPTIONS[1].unit,
  monthlySix: TERM_OPTIONS[0].monthly,
  monthlyTwelve: TERM_OPTIONS[1].monthly,
} as const;

/**
 * Deliberately bare. This carried an aphorism ("Your system of record knows the
 * gift arrived...") over a sixty word paragraph of setup, and both were cut as
 * high-level text. The concrete cards below are the argument; a hero that only
 * gestures at the argument delays it. Keep this to a plain name for the thing,
 * and put any new claim in a section a reader can check.
 */
export const HERO = {
  eyebrow: 'Design partner program',
  heading: 'Become a design partner',
} as const;

/**
 * What the platform actually does, in the terms a development or advancement
 * office measures itself by.
 *
 * This section was added because the page described the ENGAGEMENT in detail and
 * never described the PRODUCT. An institution evaluating a vendor needs to know
 * what it is getting before it evaluates how the relationship is structured.
 *
 * Every claim here is limited to what is built. Connector depth in particular
 * varies by provider and is one of the things a design partner shapes, which is
 * why the copy says the systems are connected rather than that every object in
 * them is covered.
 */
export const PLATFORM_VALUE: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: 'Post-award grant management',
    body: 'Every restricted award with its deliverables, reporting deadlines, and remaining balance by program, derived from the underlying record rather than maintained by hand in a parallel spreadsheet.',
  },
  {
    title: 'Board and funder reporting',
    body: 'Reporting packs assembled from the same data the rest of the workspace runs on, so a figure in a board packet and the same figure in a funder report cannot disagree.',
  },
  {
    title: 'Program-level operating view',
    body: 'What each program costs, which awards and gifts fund it, and what remains, presented at the level your program directors actually work rather than only in aggregate.',
  },
  {
    title: 'Stewardship trail',
    body: 'Which gifts have been acknowledged, by whom, and when, with the outstanding ones surfaced rather than discovered at the end of a quarter.',
  },
  {
    title: 'Drafting under governance',
    body: 'Phil, the assistant, drafts narratives, reports, and acknowledgements against your organisation’s own record. Actions are logged, and writes are staged for a person to approve before they take effect, so the audit trail shows who authorised what.',
  },
];

/**
 * The three structural facts an institution needs before it evaluates anything
 * else: what happens to the system of record, who carries implementation, and
 * what the commercial exposure is.
 *
 * Stated as what the partnership IS. An earlier draft framed all three as
 * denials ("not a replacement", "not an implementation project"), which makes a
 * reader hold the wrong idea in their head to understand the right one.
 */
export const WHAT_IT_IS: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: 'It reads from your system of record',
    body: 'Raiser’s Edge, Salesforce, or whichever database your team runs remains the system of record. The platform reads from it, and writes back only where you authorise it. No migration is required to begin and no gift record is moved.',
  },
  {
    title: 'Implementation is included',
    body: 'Configuration, data connection, staff training, and support for the full term are carried by us at no additional cost. At your scale this work is normally scoped and quoted separately, and commonly runs from twenty five to one hundred thousand dollars in the first year.',
  },
  {
    title: 'The rate is fixed and stated in advance',
    body: 'It is published above rather than quoted, and it does not increase during the term or on renewal. The engagement may be ended in any month with thirty days written notice, and the unused balance is returned.',
  },
];

/** What the partner directs. The influence half of the arrangement. */
export const WHAT_YOU_GET: ReadonlyArray<string> = [
  'Two prioritised builds each quarter that you specify. They enter development ahead of the standing roadmap, and you review them before release.',
  'A written response to every other request you raise, including those we decline and the reasoning for declining them.',
  'A direct channel to the people building the platform rather than a support queue, with a one business day response commitment and same week resolution for anything blocking your staff.',
  'Implementation, data connection, staff training, and support included for the full term.',
  'The founding partner rate retained for the life of the account, at half of published pricing.',
  'Full export of your data on demand in a documented format, and deletion on request at the close of the engagement.',
];

/** What the engagement requires from them. Vague obligations are what kill these. */
export const WHAT_WE_ASK: ReadonlyArray<string> = [
  'An executive sponsor and a named day to day operator. The operator is the more important of the two.',
  'Forty five minutes every other week, scheduled for the duration of the term.',
  'One workflow carried end to end: a board report or a funder report produced in the platform rather than alongside it.',
  'A candid assessment, including where the platform falls short of what your office requires.',
  'At the close of the engagement, and only if you are satisfied with it: attribution, a reference quote, and one introduction to a peer institution.',
];

/**
 * The disclosure. It is stated before the application rather than left for a
 * security review to surface, and it is written as posture rather than apology.
 */
export const PLAIN_TRUTH: ReadonlyArray<string> = [
  'The platform is early. At your scale you would be our largest partner, and some of what your office requires is not yet built. That is the premise of a design partnership rather than a caveat to it.',
  'We do not hold SOC 2 certification. If your information security review requires it as a precondition, say so in the application and we will provide our current posture in writing rather than a roadmap.',
  'The engagement may be ended in any month with thirty days notice and the unused balance returned. That provision exists because the risk of adopting an early platform is real, and it should not rest entirely with you.',
];

export const TERMS_INTRO =
  'Select a term. Implementation, training, and support are included in both.';

export const FORM_INTRO = {
  heading: 'Application',
  blurb:
    'This is an application rather than a signup, so it asks for more than an email address. The most important field is the one describing the work your office currently does by hand; please answer it specifically.',
} as const;

export const SUCCESS = {
  heading: 'Application received',
  body: 'Applications are reviewed by a member of the team, typically within two business days. If there is a fit we will follow up with times to speak. If there is not, we will tell you that rather than leave it open.',
} as const;

// ── Field options ──────────────────────────────────────────────────────────

export const BUDGET_BANDS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'under_1m', label: 'Under $1M' },
  { value: '1m_5m', label: '$1M to $5M' },
  { value: '5m_25m', label: '$5M to $25M' },
  { value: '25m_100m', label: '$25M to $100M' },
  { value: 'over_100m', label: 'Over $100M' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

export const TEAM_BANDS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '1_2', label: '1 to 2 people' },
  { value: '3_5', label: '3 to 5 people' },
  { value: '6_15', label: '6 to 15 people' },
  { value: '16_40', label: '16 to 40 people' },
  { value: 'over_40', label: 'More than 40 people' },
];

export const TIMELINES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'now', label: 'Now, this is an active problem' },
  { value: 'this_quarter', label: 'This quarter' },
  { value: 'this_year', label: 'Sometime this year' },
  { value: 'exploring', label: 'Just exploring' },
];

/** Systems we already connect to, plus room to say something else. */
export const SYSTEM_OPTIONS: ReadonlyArray<string> = [
  'Raiser’s Edge NXT',
  'Financial Edge NXT',
  'Salesforce / NPSP',
  'Bloomerang',
  'DonorPerfect',
  'Little Green Light',
  'Neon CRM',
  'Kindful',
  'Sage Intacct',
  'NetSuite',
  'QuickBooks',
  'Mailchimp',
  'HubSpot',
  'Spreadsheets',
];
