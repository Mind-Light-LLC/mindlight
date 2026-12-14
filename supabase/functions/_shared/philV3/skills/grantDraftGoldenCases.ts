/**
 * Phil grant_draft golden eval fixtures (Edge / Deno runtime).
 *
 * Two pure data fixtures the Deno suite consumes (no `phil:eval` runner rewire;
 * that is out of scope per the story):
 *   - `draftFromFullLedger`: a complete source pack (NOFO questions + Mission
 *     Ledger + programs + outcomes + chunks) that the skill can ground, expecting
 *     a `completed`, cited draft with ledger / program / outcome citation kinds.
 *   - `abstainOnIncompleteLedger`: a requested section whose only sources are
 *     empty (no citable Ledger / program / outcome / chunk), expecting an
 *     `abstained` envelope and NO write.
 *
 * Each fixture carries the inbound `message`, the `session`, the scripted
 * `sourcePack` the fake port returns, the per-section scripted provider replies
 * (so the suite needs no live LLM), the `requestedSections` (the turn ctx), the
 * `expectedStatus`, and the `expectedCitedClaimKinds`. Pure data; no I/O, no
 * provider, no DB, no `any`. No em dashes.
 */

import type { PhilV3CitationKind } from '../citation.ts';
import type { SkillMessage, SkillSession } from './types.ts';
import type { GrantDraftSourcePack, VoiceFacet } from './grantDraft.io.ts';

/** A scripted provider reply for one NOFO question id (text the fake provider returns). */
export interface ScriptedSectionReply {
  questionId: string;
  /** The raw provider text (JSON with inline `[kind:...]` markers). */
  text: string;
}

/** One pure grant_draft golden fixture. */
export interface GrantDraftGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  /** Opportunity id threaded into the turn ctx.extra. */
  opportunityId: string;
  /** Requested NOFO section ids (turn ctx.extra.requestedSections); empty drafts all. */
  requestedSections: string[];
  /** The source pack the fake port returns for this fixture. */
  sourcePack: GrantDraftSourcePack;
  /** Per-question scripted provider replies the fake provider returns. */
  scriptedReplies: ScriptedSectionReply[];
  /** Expected terminal envelope status. */
  expectedStatus: 'completed' | 'abstained';
  /** The citation kinds the surviving cited draft is expected to carry. */
  expectedCitedClaimKinds: PhilV3CitationKind[];
}

const SESSION: SkillSession = { id: 'golden-session-1', nonprofitId: 'np-golden', channel: 'web' };

function message(text: string): SkillMessage {
  return {
    userId: 'user-golden',
    nonprofitId: 'np-golden',
    channel: 'web',
    sessionToken: 'tok-golden',
    text,
    receivedAt: new Date(0).toISOString(),
  };
}

// ─── Fixture 1: draft from a full Ledger ─────────────────────────────────────

const FULL_OPPORTUNITY_ID = 'opp-golden-full';

const FULL_PACK: GrantDraftSourcePack = {
  opportunity: {
    id: FULL_OPPORTUNITY_ID,
    questions: [
      {
        id: 'need',
        text: 'Describe the community need your program addresses.',
        section: 'Statement of Need',
        type: 'narrative',
        wordLimit: 250,
        requirements: null,
      },
      {
        id: 'outcomes',
        text: 'What measurable outcomes has your program achieved?',
        section: 'Outcomes',
        type: 'narrative',
        wordLimit: 250,
        requirements: null,
      },
    ],
    hiddenRequirements: [
      {
        requirement: 'Applicant must be a 501(c)(3) in good standing.',
        category: 'eligibility',
        severity: 'nice_to_have',
        sourceContext: null,
        recommendation: null,
      },
    ],
  },
  ledger: [
    {
      snippet: 'We expand access to youth mentoring for at-risk youth in California.',
      citation: { kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-golden-1' },
    },
    {
      snippet: 'Mentorship programs pairing students with trained adult mentors.',
      citation: { kind: 'ledger', table: 'nonprofit_pillars', rowId: 'pillar-golden-1' },
    },
  ],
  programs: [
    {
      programId: 'program-golden-1',
      name: 'After-School Mentoring',
      snippet: 'Weekly mentoring sessions serving 200 students across 4 sites.',
      citation: { kind: 'program', programId: 'program-golden-1' },
    },
  ],
  outcomes: [
    {
      outcomeId: 'outcome-golden-1',
      snippet: 'Graduation rate: 92 of 100 mentored students graduated on time.',
      citation: { kind: 'outcome', outcomeId: 'outcome-golden-1' },
    },
  ],
  chunks: [
    {
      chunkId: 'chunk-golden-1',
      snippet: 'Independent survey found 88 percent of mentees reported improved confidence.',
      citation: { kind: 'chunk', chunkId: 'chunk-golden-1', score: 0.9 },
    },
  ],
};

/**
 * Scripted replies that cite real pack ids inline. The skill keeps a sentence
 * only when its `[kind:...]` marker resolves to a live, declared pack citation,
 * so both sections ground and the draft completes.
 */
const FULL_REPLIES: ScriptedSectionReply[] = [
  {
    questionId: 'need',
    text: JSON.stringify({
      content:
        'We serve at-risk youth in California through youth mentoring [ledger:nonprofit_mission:mission-golden-1]. ' +
        'Our After-School Mentoring program reaches 200 students across four sites [program:program-golden-1].',
      citations: [
        { kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-golden-1' },
        { kind: 'program', programId: 'program-golden-1' },
      ],
    }),
  },
  {
    questionId: 'outcomes',
    text: JSON.stringify({
      content:
        '92 of 100 mentored students graduated on time [outcome:outcome-golden-1]. ' +
        'An independent survey found 88 percent reported improved confidence [chunk:chunk-golden-1].',
      citations: [
        { kind: 'outcome', outcomeId: 'outcome-golden-1' },
        { kind: 'chunk', chunkId: 'chunk-golden-1', score: 0.9 },
      ],
    }),
  },
];

/** Full-Ledger golden case: a complete, citable pack yields a completed cited draft. */
export const draftFromFullLedger: GrantDraftGoldenCase = {
  name: 'draftFromFullLedger',
  message: message('draft our grant application'),
  session: SESSION,
  opportunityId: FULL_OPPORTUNITY_ID,
  requestedSections: [],
  sourcePack: FULL_PACK,
  scriptedReplies: FULL_REPLIES,
  expectedStatus: 'completed',
  expectedCitedClaimKinds: ['ledger', 'program', 'outcome', 'chunk'],
};

// ─── Fixture 2: abstain on an incomplete Ledger ─────────────────────────────

const ABSTAIN_OPPORTUNITY_ID = 'opp-golden-abstain';

/**
 * The opportunity has a dealbreaker requirement that maps to the requested
 * `audited_financials` section, but the org has NO citable program / outcome /
 * chunk source to ground it (and the ledger is empty), so the skill abstains and
 * never writes.
 */
const ABSTAIN_PACK: GrantDraftSourcePack = {
  opportunity: {
    id: ABSTAIN_OPPORTUNITY_ID,
    questions: [
      {
        id: 'audited_financials',
        text: 'Provide audited financial statements and your independent audit results.',
        section: 'Audited Financials',
        type: 'narrative',
        wordLimit: 250,
        requirements: null,
      },
    ],
    hiddenRequirements: [
      {
        requirement: 'audited_financials',
        category: 'compliance',
        severity: 'dealbreaker',
        sourceContext: null,
        recommendation: 'Attach the most recent independent audit.',
      },
    ],
  },
  // A single non-empty ledger row exists so the skill passes the "any citable
  // source" gate and reaches per-section grounding, where the dealbreaker section
  // has no source that the scripted reply can cite -> abstain.
  ledger: [
    {
      snippet: 'We run a community garden.',
      citation: { kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-abstain-1' },
    },
  ],
  programs: [],
  outcomes: [],
  chunks: [],
};

/**
 * The model returns an answer with NO resolvable citation for the dealbreaker
 * section (it cites an id not in the pack), so every sentence is stripped and the
 * dealbreaker section cannot be grounded -> the whole draft abstains.
 */
const ABSTAIN_REPLIES: ScriptedSectionReply[] = [
  {
    questionId: 'audited_financials',
    text: JSON.stringify({
      content:
        'Our most recent audit was clean with no material findings [outcome:does-not-exist].',
      citations: [{ kind: 'outcome', outcomeId: 'does-not-exist' }],
    }),
  },
];

/** Abstain golden case: a dealbreaker section with no groundable source abstains, no write. */
export const abstainOnIncompleteLedger: GrantDraftGoldenCase = {
  name: 'abstainOnIncompleteLedger',
  message: message('draft the grant application for us'),
  session: SESSION,
  opportunityId: ABSTAIN_OPPORTUNITY_ID,
  requestedSections: ['audited_financials'],
  sourcePack: ABSTAIN_PACK,
  scriptedReplies: ABSTAIN_REPLIES,
  expectedStatus: 'abstained',
  expectedCitedClaimKinds: [],
};

// ─── Fixture 3: methodology + voice shape the draft, never become citations ──

const FACET_OPPORTUNITY_ID = 'opp-golden-facets';

/**
 * A single "Statement of Need" question with one citable ledger source. A
 * methodology section (passed explicitly by the prompt test; the skill no longer
 * loads one) and the voice facet shape the prompt, but neither is in the
 * citable arrays. The scripted reply cites ONLY the ledger row, so methodology and
 * voice can never appear as a surviving citation.
 */
const FACET_PACK: GrantDraftSourcePack = {
  opportunity: {
    id: FACET_OPPORTUNITY_ID,
    questions: [
      {
        id: 'need',
        text: 'Describe the community need your program addresses.',
        section: 'Statement of Need',
        type: 'narrative',
        wordLimit: 250,
        requirements: null,
      },
    ],
    hiddenRequirements: [],
  },
  ledger: [
    {
      snippet: 'We expand access to youth mentoring for at-risk youth in California.',
      citation: { kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-facets-1' },
    },
  ],
  programs: [],
  outcomes: [],
  chunks: [],
};

/**
 * The reply grounds the one factual sentence with the ledger citation only. The
 * skill keeps the cited sentence; methodology / lexicon / voice never appear as
 * citations because they are not citable sources.
 */
const FACET_REPLIES: ScriptedSectionReply[] = [
  {
    questionId: 'need',
    text: JSON.stringify({
      content:
        'We serve at-risk youth in California through youth mentoring [ledger:nonprofit_mission:mission-facets-1].',
      citations: [{ kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-facets-1' }],
    }),
  },
];

/**
 * The org voice facet for the voice-shapes-wording golden case. It carries tone
 * descriptors and preferred phrasings the prompt should adopt, but it is NON-citable
 * (it has no citation), so it shapes wording only and never satisfies a citation.
 */
export const FACET_VOICE: VoiceFacet = {
  toneDescriptors: ['warm', 'plain-spoken'],
  preferredPhrasings: ['young people we serve'],
  avoidPhrasings: ['at-risk youth'],
  styleNotes: 'Short paragraphs. Name the young person, not the category.',
};

/**
 * Methodology / voice golden case: a complete, citable pack drafts a cited section.
 * The Deno suite asserts (a) the methodology block is in the prompt but not a
 * citation, (b) with the voice facet the voice block is in the prompt but not a
 * citation, and (c) cite-or-strip and the surviving citation kinds are unchanged
 * (only the ledger kind survives). The same fixture run WITHOUT a voice profile
 * exercises the no-guidance path (still grounds and cites).
 */
export const draftWithMethodologyAndVoice: GrantDraftGoldenCase = {
  name: 'draftWithMethodologyAndVoice',
  message: message('draft the statement of need for our grant'),
  session: SESSION,
  opportunityId: FACET_OPPORTUNITY_ID,
  requestedSections: ['need'],
  sourcePack: FACET_PACK,
  scriptedReplies: FACET_REPLIES,
  expectedStatus: 'completed',
  expectedCitedClaimKinds: ['ledger'],
};

/**
 * Cite-or-strip-with-facets golden case: the reply has one ledger-cited sentence
 * and one factual sentence whose citation is NOT in the pack. Even with methodology
 * and voice guidance attached, the uncited sentence is stripped (methodology / voice
 * never satisfy a citation). Only the ledger citation survives.
 */
const FACET_STRIP_REPLIES: ScriptedSectionReply[] = [
  {
    questionId: 'need',
    text: JSON.stringify({
      content:
        'We serve at-risk youth in California through youth mentoring [ledger:nonprofit_mission:mission-facets-1]. ' +
        'Our program tripled the local graduation rate last year [outcome:does-not-exist].',
      citations: [
        { kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-facets-1' },
        { kind: 'outcome', outcomeId: 'does-not-exist' },
      ],
    }),
  },
];

/** Cite-or-strip golden case with facets attached: the uncited sentence is still stripped. */
export const citeOrStripWithFacets: GrantDraftGoldenCase = {
  name: 'citeOrStripWithFacets',
  message: message('draft the statement of need for our grant'),
  session: SESSION,
  opportunityId: FACET_OPPORTUNITY_ID,
  requestedSections: ['need'],
  sourcePack: FACET_PACK,
  scriptedReplies: FACET_STRIP_REPLIES,
  expectedStatus: 'completed',
  expectedCitedClaimKinds: ['ledger'],
};

/** All golden cases, for a suite that iterates them. */
export const GRANT_DRAFT_GOLDEN_CASES: readonly GrantDraftGoldenCase[] = [
  draftFromFullLedger,
  abstainOnIncompleteLedger,
  draftWithMethodologyAndVoice,
  citeOrStripWithFacets,
];
