/**
 * Phil OPERATIONAL golden eval cases (Edge / Deno runtime).
 *
 * The measuring stick for the Operating Intelligence program (Slice F of
 * docs/engineering/PHIL_OPERATING_INTELLIGENCE_PROGRAM.md). Where the existing
 * `assistGoldenCases.ts` proves the assist loop's mechanics, THIS suite proves
 * the product property Dishant asked for: any operational question resolves to
 * the RIGHT tabs, grounds honestly, and is not vetoed.
 *
 * Each case is pure data encoding the five North-Star expectations so the same
 * fixtures can drive every metric as the runners land:
 *   - N1 locate      -> `expectedSkill` (which skill/route should own the turn)
 *   - N2 compose     -> `expectedSurfaces` (which dashboard tabs it must consult)
 *   - N3 ground      -> `expectedStatus` + `expectedCitedKinds` (grounded, not vetoed)
 *   - N5 efficient   -> `answerTokenBand` (target completion size for the intent)
 * N4 (provenance chips) is asserted at the frame layer once Slice D lands; the
 * `expectedSurfaces` here is the same source of truth the chip labels derive from.
 *
 * These cases are deliberately weighted to the OPERATIONAL reality of a nonprofit
 * (money, donors, programs, people, cross-tab), not the grant pipeline, because
 * the grant-shaped evidence ontology was exactly the blind spot that vetoed real
 * answers (see the evidence-ontology fix). The cross-tab cases are the whole point
 * of the platform: one question, several tabs, one synthesized answer.
 *
 * Pure data. No I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { PhilV3CitationKind } from '../citation.ts';

/** The intent depth band that governs the target completion size (N5). */
export type AnswerTokenBand = 'terse' | 'structured';

/** One operational golden case: a real question + its five-metric expectations. */
export interface OperationalGoldenCase {
  /** Stable case id (kebab), used in test names and the metric rollup. */
  name: string;
  /** The user's question, verbatim as a nonprofit operator would phrase it. */
  question: string;
  /** N1: the skill that should own this turn. Operational reads default to assist. */
  expectedSkill: 'assist' | 'grant_search' | 'donor_brief' | 'strategize';
  /** N2: the dashboard tabs the answer must draw from (atlas labels). */
  expectedSurfaces: readonly string[];
  /** N3: the terminal envelope status a grounded, answerable org should reach. */
  expectedStatus: 'completed' | 'abstained';
  /**
   * N3: the citation kinds a correct grounded answer carries. Empty for a turn
   * that legitimately asserts no org fact (a capability / how-to answer).
   */
  expectedCitedKinds: readonly PhilV3CitationKind[];
  /** N5: the target completion band for this intent (verbosity governor). */
  answerTokenBand: AnswerTokenBand;
}

/**
 * The operational suite (Slice F, first growth pass: 10 seed cases -> 30).
 * Spans every operational tab (Finance, Donors, Programs, Team, Campaigns,
 * Events) plus the cross-tab cases that are the whole point of the platform, a
 * capability/how-to pair that legitimately assert no org fact, one
 * `donor_brief` case, and one `strategize` case, so N1 measures routing across
 * every skill an operational question can reach, not just `assist`. This can
 * still grow toward the spec's 40-80 ceiling (docs/engineering/
 * PHIL_OPERATING_INTELLIGENCE_PROGRAM.md), including Verification and Client
 * Portal once their read tools land (Slice C). Ordered single-tab first (by
 * tab), then cross-tab, then a skill-diversity case, then capability.
 *
 * Events is a config-hidden nav tab today (`workspaceAtlas.ts`, as of
 * 2026-07-13): there is no visible "Events" window in the dashboard, but the
 * aware loop's `list_recent_events` read tool (world-model registry) already
 * reads the real `nonprofit_events` table and cites it with the `event` kind
 * (`_shared/philV3/agent/readTools.ts`). The Events cases below hold `assist`
 * to the read capability that exists today; `expectedSurfaces: ['Events']` is
 * aspirational against the CURRENT atlas and should gain a real atlas entry the
 * day the tab ships (a Slice C/D follow-up, not this slice's job).
 */
export const OPERATIONAL_GOLDEN_CASES: readonly OperationalGoldenCase[] = [
  // --- Single-tab money (the kind that was being vetoed) ---
  {
    name: 'recent-revenue',
    question: 'How much money have we brought in over the last month?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Finance'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['financial'],
    answerTokenBand: 'terse',
  },
  {
    name: 'burn-runway',
    question: 'What is our current burn and how much runway do we have?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Finance'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['financial'],
    answerTokenBand: 'structured',
  },
  // --- Single-tab donors ---
  {
    name: 'top-donors',
    question: 'Who are our top donors this year?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Donors'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['donation'],
    answerTokenBand: 'terse',
  },
  {
    name: 'unthanked-gifts',
    question: 'Which donors have we not thanked yet?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Donors'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['donation'],
    answerTokenBand: 'terse',
  },
  // --- Single-tab programs / people ---
  {
    name: 'active-programs',
    question: 'What programs are we running right now?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Programs'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['program'],
    answerTokenBand: 'terse',
  },
  {
    name: 'team-roster',
    question: 'Who is on our team and what do they do?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Team'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['team'],
    answerTokenBand: 'structured',
  },
  // --- Cross-tab: the whole point of the platform ---
  {
    name: 'program-funding-health',
    question: 'How is our youth program doing on funding versus what it costs to run?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Programs', 'Finance'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['program', 'financial'],
    answerTokenBand: 'structured',
  },
  {
    name: 'lapsed-donors-for-reported-program',
    question: 'Which lapsed donors previously gave to the program we are about to report on?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Donors', 'Programs'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['donation', 'program'],
    answerTokenBand: 'structured',
  },
  {
    name: 'board-money-and-stewardship',
    question:
      'Give me a board-ready money summary and flag any major donors we still owe a thank-you.',
    expectedSkill: 'assist',
    expectedSurfaces: ['Finance', 'Donors'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['financial', 'donation'],
    answerTokenBand: 'structured',
  },
  // --- Single-tab money (additional) ---
  {
    name: 'expense-breakdown',
    question: 'What did we spend the most money on last quarter?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Finance'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['financial'],
    answerTokenBand: 'terse',
  },
  {
    name: 'budget-variance',
    question: 'Are we tracking over or under our annual budget so far this year?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Finance'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['financial'],
    answerTokenBand: 'structured',
  },
  // --- Single-tab donors (additional) ---
  {
    name: 'recurring-donors',
    question: 'Do we have any recurring monthly donors right now?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Donors'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['donation'],
    answerTokenBand: 'terse',
  },
  {
    name: 'average-gift-size',
    question: 'What has our average gift size been this year?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Donors'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['donation'],
    answerTokenBand: 'terse',
  },
  // --- Single-tab donors: a NAMED-subject brief routes to donor_brief, not assist ---
  {
    name: 'named-donor-brief',
    question: 'Give me a brief on our donor Maria Lopez.',
    expectedSkill: 'donor_brief',
    expectedSurfaces: ['Donors'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['donation'],
    answerTokenBand: 'terse',
  },
  // --- Single-tab programs (additional) ---
  {
    name: 'program-reach',
    question: 'How many people did our meal delivery program serve last month?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Programs'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['program'],
    answerTokenBand: 'terse',
  },
  // --- Single-tab team (additional) ---
  {
    name: 'team-headcount',
    question: 'How many active staff members are on our team right now?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Team'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['team'],
    answerTokenBand: 'terse',
  },
  {
    name: 'program-team-lead',
    question: 'Which staff member currently leads our volunteer program?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Team'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['team'],
    answerTokenBand: 'terse',
  },
  // --- Single-tab campaigns (no case yet covered Campaigns alone) ---
  {
    name: 'campaign-performance',
    question: 'How is our fall fundraising campaign performing so far?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Campaigns'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['campaign'],
    answerTokenBand: 'structured',
  },
  {
    name: 'top-campaign',
    question: 'Which of our campaigns has raised the most money this year?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Campaigns'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['campaign'],
    answerTokenBand: 'terse',
  },
  // --- Single-tab events (no case yet covered Events; see file header note) ---
  {
    name: 'event-calendar',
    question: 'What fundraising events have we hosted or scheduled recently?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Events'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['event'],
    answerTokenBand: 'terse',
  },
  // --- Cross-tab (additional): the real-operator questions that span tabs ---
  {
    name: 'underfunded-program',
    question: 'Which of our programs is underfunded relative to what it costs to run?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Programs', 'Finance'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['program', 'financial'],
    answerTokenBand: 'structured',
  },
  {
    name: 'lapsed-donors-named-program',
    question: 'Which lapsed donors previously gave to our community garden program?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Donors', 'Programs'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['donation', 'program'],
    answerTokenBand: 'structured',
  },
  {
    name: 'people-served-vs-cost',
    question: 'How many people did we serve this year and what did that cost us per person?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Programs', 'Finance'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['program', 'financial'],
    answerTokenBand: 'structured',
  },
  {
    name: 'campaign-top-donor-overlap',
    question: 'Which campaign brought in most of the gifts from our top donors?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Campaigns', 'Donors'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['campaign', 'donation'],
    answerTokenBand: 'structured',
  },
  {
    name: 'event-attendee-lapsed-check',
    question: 'Which donors came to our gala last spring but have not given again since?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Events', 'Donors'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['event', 'donation'],
    answerTokenBand: 'structured',
  },
  {
    name: 'event-cost-vs-raised',
    question: 'Did our spring benefit event bring in more than it cost to put on?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Events', 'Finance'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['event', 'financial'],
    answerTokenBand: 'structured',
  },
  {
    name: 'program-lead-and-funding',
    question: 'Who runs our youth mentorship program and how well is it funded?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Team', 'Programs', 'Finance'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['team', 'program', 'financial'],
    answerTokenBand: 'structured',
  },
  // --- Skill diversity: an operational read that is NOT assist (strategize) ---
  {
    name: 'overall-health-check',
    question: 'How are we doing overall as an organization right now?',
    expectedSkill: 'strategize',
    expectedSurfaces: ['Programs', 'Finance'],
    expectedStatus: 'completed',
    expectedCitedKinds: ['program', 'financial'],
    answerTokenBand: 'structured',
  },
  // --- Capability / how-to: legitimately asserts NO org fact (must not fabricate) ---
  {
    name: 'how-to-add-a-donor',
    question: 'How do I add a new donor to the system?',
    expectedSkill: 'assist',
    expectedSurfaces: ['Donors'],
    expectedStatus: 'completed',
    expectedCitedKinds: [],
    answerTokenBand: 'terse',
  },
  {
    name: 'how-to-find-donor-history',
    question: "How do I look up a specific donor's giving history in the system?",
    expectedSkill: 'assist',
    expectedSurfaces: ['Donors'],
    expectedStatus: 'completed',
    expectedCitedKinds: [],
    answerTokenBand: 'terse',
  },
];

/**
 * The distinct citation kinds the operational suite expects to survive the
 * evidence gate. This is the exact set `assist.allowedCitationKinds` MUST cover;
 * a kind here that is not on the allow-list is the veto-crash regression.
 */
export const OPERATIONAL_EXPECTED_KINDS: readonly PhilV3CitationKind[] = [
  ...new Set(OPERATIONAL_GOLDEN_CASES.flatMap((c) => c.expectedCitedKinds)),
];
