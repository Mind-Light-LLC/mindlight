/**
 * Phil grant methodology test fixtures (Edge / Deno runtime).
 *
 * Deterministic fixtures the Deno methodology test asserts against: section-match
 * expectations (a NOFO question or label maps to the right section key) and the
 * unknown-input case that must fall back to the safe default. Pure data; no I/O,
 * no `any`, no em dashes.
 */

import type { MethodologySectionKey } from './grantMethodology.ts';

/** One section-match expectation: a question maps to an expected section key. */
export interface MethodologyMatchCase {
  name: string;
  /** The NOFO question or section label fed to `methodologyForSection`. */
  question: string;
  /** The section key the helper is expected to return. */
  expectedKey: MethodologySectionKey;
}

/** Known-section match expectations, one per curated section plus realistic phrasings. */
export const METHODOLOGY_MATCH_CASES: readonly MethodologyMatchCase[] = [
  {
    name: 'need-by-label',
    question: 'Statement of Need',
    expectedKey: 'statement_of_need',
  },
  {
    name: 'need-by-question',
    question: 'Describe the community need your program addresses.',
    expectedKey: 'statement_of_need',
  },
  {
    name: 'goals-by-question',
    question: 'What are the goals and objectives of this project?',
    expectedKey: 'goals_and_objectives',
  },
  {
    name: 'approach-by-question',
    question: 'Describe your approach and the methods you will use to implement the work plan.',
    expectedKey: 'approach_and_methods',
  },
  {
    name: 'evaluation-by-question',
    question: 'How will you evaluate outcomes and measure the impact of the program?',
    expectedKey: 'evaluation_and_outcomes',
  },
  {
    name: 'capacity-by-question',
    question: 'Describe your organizational capacity and track record delivering similar work.',
    expectedKey: 'organizational_capacity',
  },
  {
    name: 'budget-by-question',
    question: 'Provide a budget narrative that justifies each cost.',
    expectedKey: 'budget_narrative',
  },
  {
    name: 'sustainability-by-question',
    question: 'How will the project be sustained after the grant period ends?',
    expectedKey: 'sustainability',
  },
];

/**
 * Inputs that match no specific section and MUST fall back to the safe default
 * (never an empty result). The default carries the `approach_and_methods` key but
 * a distinct general title, so the test asserts the title rather than the key.
 */
export const METHODOLOGY_DEFAULT_INPUTS: readonly string[] = [
  '',
  '   ',
  'Please upload your logo as a PNG file.',
  'List the colors used in your brand palette.',
];

/** The general-narrative title the default section carries, for the fallback assertion. */
export const DEFAULT_SECTION_TITLE = 'General Narrative';
