/**
 * Client mirror of the Phil grant methodology (browser / Vite runtime).
 *
 * The canonical methodology lives in the Edge module
 * `supabase/functions/_shared/phil/knowledge/grantMethodology.ts`, which the
 * grant_draft skill consumes. The app build cannot import that module (it uses
 * `.ts`-extension Deno imports and lives outside the app tsconfig), so this is a
 * DUPLICATE-ON-PURPOSE mirror in app-idiomatic TypeScript for the Answer Studio
 * advisory reviewer-readiness checklist.
 *
 * `METHODOLOGY_VERSION` here MUST equal the Edge constant; the drift test
 * `knowledgeVersion.test.ts` reads the Edge module text and asserts they match, so
 * the two cannot silently diverge. This is static knowledge, NOT data access, so
 * the `@api`-only rule does not apply. No `any`, no em dashes.
 */

/** Semantic version of the curated methodology. Must equal the Edge METHODOLOGY_VERSION. */
export const METHODOLOGY_VERSION = '1.0.0';

/** The stable key for a methodology section (mirrors the Edge union). */
export type MethodologySectionKey =
  | 'statement_of_need'
  | 'goals_and_objectives'
  | 'approach_and_methods'
  | 'evaluation_and_outcomes'
  | 'organizational_capacity'
  | 'budget_narrative'
  | 'sustainability';

/** Guidance for one grant section: what a strong section contains and in what order. */
export interface MethodologySection {
  key: MethodologySectionKey;
  title: string;
  purpose: string;
  structure: string[];
  pitfalls: string[];
  matchKeywords: string[];
}

/** The curated section guidance, mirrored from the Edge module. */
export const METHODOLOGY_SECTIONS: MethodologySection[] = [
  {
    key: 'statement_of_need',
    title: 'Statement of Need',
    purpose:
      'Establish the problem and who it affects with evidence, before any mention of the applicant solution.',
    structure: [
      'Open with the specific problem and the population and place it affects.',
      'Quantify the gap with current, local, cited data rather than national generalities.',
      'Show why the need is urgent and what happens if it goes unaddressed.',
      'Connect the documented need to the funder priorities for this opportunity.',
      'Close by naming the gap your project will fill, setting up the approach section.',
    ],
    pitfalls: [
      'Describing the organization or its program before the problem is established.',
      'Using only national statistics when the funder expects local evidence.',
      'Asserting need without a source the reader can trust.',
    ],
    matchKeywords: [
      'need',
      'statement of need',
      'problem',
      'problem statement',
      'community need',
      'gap',
      'challenge',
      'why',
    ],
  },
  {
    key: 'goals_and_objectives',
    title: 'Goals and Objectives',
    purpose:
      'State the long-term result and translate it into specific, measurable, time-bound objectives.',
    structure: [
      'State one or a few broad goals that name the long-term change sought.',
      'Under each goal, list objectives that are specific, measurable, achievable, relevant, and time-bound.',
      'Pair each objective with a target value and a timeframe.',
      'Make sure each objective traces back to a need named in the statement of need.',
      'Keep goals and objectives distinct: goals set direction, objectives are the measurable steps.',
    ],
    pitfalls: [
      'Writing objectives that cannot be measured or have no deadline.',
      'Confusing activities (what you will do) with objectives (the change you will achieve).',
      'Listing more objectives than the project can realistically deliver.',
    ],
    matchKeywords: [
      'goal',
      'goals',
      'objective',
      'objectives',
      'aims',
      'smart',
      'targets',
      'goals and objectives',
    ],
  },
  {
    key: 'approach_and_methods',
    title: 'Approach and Methods',
    purpose: 'Explain what you will do and why it will work, grounded in a clear theory of change.',
    structure: [
      'Summarize the theory of change: why these activities are expected to produce the outcomes.',
      'Describe the key activities in the order they will happen, with who does what.',
      'Tie each major activity to the objective it advances.',
      'Cite the evidence base or prior practice that supports the chosen approach.',
      'Present a realistic timeline or work plan with milestones.',
    ],
    pitfalls: [
      'Listing activities without explaining why they will produce the intended change.',
      'Omitting the timeline or the staffing for the work.',
      'Proposing an approach that does not match the objectives.',
    ],
    matchKeywords: [
      'approach',
      'method',
      'methods',
      'methodology',
      'activities',
      'work plan',
      'workplan',
      'implementation',
      'theory of change',
      'logic model',
      'project design',
      'program design',
    ],
  },
  {
    key: 'evaluation_and_outcomes',
    title: 'Evaluation and Outcomes',
    purpose:
      'Show how you will measure whether the project worked, distinguishing outputs from outcomes.',
    structure: [
      'Name the outcomes the project will achieve and the indicators that measure each.',
      'Distinguish outputs (units of activity) from outcomes (the resulting change).',
      'State the data sources, collection methods, and the schedule for measurement.',
      'Establish a baseline so change can be measured against a documented starting point.',
      'Explain how findings will be used to learn, improve, and report.',
    ],
    pitfalls: [
      'Reporting only outputs and calling them outcomes.',
      'Naming outcomes with no indicator or data source to measure them.',
      'Omitting a baseline, so progress cannot be demonstrated.',
    ],
    matchKeywords: [
      'evaluation',
      'outcome',
      'outcomes',
      'measure',
      'measurement',
      'metrics',
      'indicators',
      'impact',
      'results',
      'data',
      'monitoring',
    ],
  },
  {
    key: 'organizational_capacity',
    title: 'Organizational Capacity',
    purpose:
      'Demonstrate the applicant ability to deliver the project through experience, staff, and systems.',
    structure: [
      'Summarize the organization mission and relevant track record on similar work.',
      'Describe the qualified staff and leadership who will carry out the project.',
      'Show sound financial and administrative systems that can manage the award.',
      'Name key partners and the role each plays.',
      'Connect the demonstrated capacity directly to the demands of this project.',
    ],
    pitfalls: [
      'Reciting organizational history without tying it to this project.',
      'Claiming capacity without naming the staff, systems, or experience behind it.',
      'Ignoring the partners the approach depends on.',
    ],
    matchKeywords: [
      'capacity',
      'organizational capacity',
      'organization',
      'qualifications',
      'experience',
      'track record',
      'staff',
      'staffing',
      'management',
      'leadership',
      'about us',
    ],
  },
  {
    key: 'budget_narrative',
    title: 'Budget Narrative',
    purpose:
      'Justify every budget line by tying its calculation and necessity to a project activity.',
    structure: [
      'Walk each major budget line and state what it is and how the amount was calculated.',
      'Tie each cost to the specific activity or objective it supports.',
      'Separate direct costs from indirect costs and state the basis for the indirect rate.',
      'Document any match or in-kind contribution and its source.',
      'Confirm the costs are reasonable, allocable, and allowable under the funder rules.',
    ],
    pitfalls: [
      'Listing amounts with no calculation or justification.',
      'Budgeting costs that do not map to any activity in the approach.',
      'Omitting the basis for the indirect cost rate or the match.',
    ],
    matchKeywords: [
      'budget',
      'budget narrative',
      'budget justification',
      'cost',
      'costs',
      'financial',
      'funding request',
      'expenses',
      'indirect',
      'match',
    ],
  },
  {
    key: 'sustainability',
    title: 'Sustainability',
    purpose: 'Show how the project or its benefits will continue after this grant ends.',
    structure: [
      'State what will continue after the grant period and why it matters.',
      'Describe the diversified funding or revenue that will carry the work forward.',
      'Name partnerships or institutional commitments that support continuation.',
      'Explain how results and lessons will be sustained or scaled.',
      'Avoid signaling dependence on a single future funder.',
    ],
    pitfalls: [
      'Promising continuation with no concrete funding or partnership plan.',
      'Relying on a single future grant as the entire sustainability plan.',
      'Confusing sustainability of the program with sustainability of the organization.',
    ],
    matchKeywords: [
      'sustainability',
      'sustainable',
      'continuation',
      'continue',
      'future funding',
      'long-term',
      'long term',
      'after the grant',
    ],
  },
];

/** The safe default returned when a NOFO question or label matches no section. */
export const DEFAULT_METHODOLOGY_SECTION: MethodologySection = {
  key: 'approach_and_methods',
  title: 'General Narrative',
  purpose:
    'Answer the question directly, support every claim with evidence, and keep a clear, ordered structure.',
  structure: [
    'Open by answering the question directly in one or two sentences.',
    'Support each claim with specific, cited evidence rather than assertion.',
    'Organize the response in a logical order the reader can follow.',
    'Tie the response back to the funder priorities and the project goals.',
    'Close with the single point you most want the reviewer to remember.',
  ],
  pitfalls: [
    'Answering a different question than the one asked.',
    'Asserting claims with no evidence to back them.',
    'Burying the main point under background.',
  ],
  matchKeywords: [],
};

/**
 * Map a NOFO question or section label to the best-matching methodology guidance.
 * Mirrors the Edge scoring exactly (keyword length weighted, safe default on no
 * match), so the client checklist and the skill agree. Pure; never throws.
 */
export function methodologyForSection(question: string): MethodologySection {
  const hay = (question ?? '').toLowerCase();
  if (hay.trim().length === 0) return DEFAULT_METHODOLOGY_SECTION;
  let best: MethodologySection | null = null;
  let bestScore = 0;
  for (const section of METHODOLOGY_SECTIONS) {
    let score = 0;
    for (const kw of section.matchKeywords) {
      if (hay.includes(kw)) score += kw.length;
    }
    if (score > bestScore) {
      best = section;
      bestScore = score;
    }
  }
  return best ?? DEFAULT_METHODOLOGY_SECTION;
}
