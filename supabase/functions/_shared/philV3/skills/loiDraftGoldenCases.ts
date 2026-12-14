/**
 * Phil loi_draft golden eval fixtures (Edge / Deno runtime).
 *
 * Pure data the Deno suite consumes (no `phil:eval` runner rewire; out of scope):
 *   - `loiFromFullContext`: a complete pack (funder + Mission Ledger + program +
 *     outcome + chunk) that the skill can ground, expecting a `completed`, cited
 *     LOI with opportunity / ledger / program / outcome citation kinds.
 *   - `abstainOnEmptyOrg`: a pack with a funder but NO citable org source, expecting
 *     an `abstained` envelope and NO letter.
 *
 * Each fixture carries the inbound `message`, the `session`, the `opportunityId`
 * (threaded into ctx.extra), the scripted `sourcePack` the fake port returns, and
 * the per-section scripted provider replies (so the suite needs no live LLM). Pure
 * data; no I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { PhilV3CitationKind } from '../citation.ts';
import type { SkillMessage, SkillSession } from './types.ts';
import type { LoiDraftSourcePack, LoiSectionKey } from './loiDraft.io.ts';

/** A scripted provider reply for one LOI section key (text the fake provider returns). */
export interface ScriptedLoiReply {
  sectionKey: LoiSectionKey;
  /** The raw provider text (JSON with inline `[kind:id]` markers). */
  text: string;
}

/** One pure loi_draft golden fixture. */
export interface LoiDraftGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  /** Opportunity id threaded into the turn ctx.extra. */
  opportunityId: string;
  /** The source pack the fake port returns for this fixture. */
  sourcePack: LoiDraftSourcePack;
  /** Per-section scripted provider replies. */
  scriptedReplies: ScriptedLoiReply[];
  /** Expected terminal envelope status. */
  expectedStatus: 'completed' | 'abstained';
  /** The citation kinds the surviving cited LOI is expected to carry. */
  expectedCitedClaimKinds: PhilV3CitationKind[];
}

const SESSION: SkillSession = {
  id: 'loi-golden-session',
  nonprofitId: 'np-golden',
  channel: 'web',
};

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

// ─── Fixture 1: LOI from a full context ──────────────────────────────────────

const FULL_OPPORTUNITY_ID = 'opp-loi-full';

const FULL_PACK: LoiDraftSourcePack = {
  funder: {
    origin: 'opportunity',
    label: 'The Example Foundation',
    snippet:
      'Youth Opportunity Grant. Supports youth mentoring in California. Funding range: 25000 to 100000.',
    citation: { kind: 'opportunity', opportunityId: FULL_OPPORTUNITY_ID },
  },
  ledger: [
    {
      snippet: 'We expand access to youth mentoring for at-risk youth in California.',
      citation: { kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-loi-1' },
    },
  ],
  programs: [
    {
      programId: 'program-loi-1',
      name: 'After-School Mentoring',
      snippet: 'Weekly mentoring sessions serving 200 students across 4 sites.',
      citation: { kind: 'program', programId: 'program-loi-1' },
    },
  ],
  outcomes: [
    {
      outcomeId: 'outcome-loi-1',
      snippet: 'Graduation rate: 92 of 100 mentored students graduated on time.',
      citation: { kind: 'outcome', outcomeId: 'outcome-loi-1' },
    },
  ],
  chunks: [
    {
      chunkId: 'chunk-loi-1',
      snippet: 'An independent survey found 88 percent of mentees reported improved confidence.',
      citation: { kind: 'chunk', chunkId: 'chunk-loi-1', score: 0.9 },
    },
  ],
};

/** Scripted replies that cite real pack ids inline so each section grounds. */
const FULL_REPLIES: ScriptedLoiReply[] = [
  {
    sectionKey: 'fit_with_funder',
    text: JSON.stringify({
      content:
        'The Example Foundation supports youth mentoring in California [opportunity:opp-loi-full]. ' +
        'Our mission expands access to youth mentoring for at-risk youth in California [ledger:nonprofit_mission:mission-loi-1].',
      citations: [
        { kind: 'opportunity', opportunityId: FULL_OPPORTUNITY_ID },
        { kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-loi-1' },
      ],
    }),
  },
  {
    sectionKey: 'community_need',
    text: JSON.stringify({
      content:
        'We serve at-risk youth in California through youth mentoring [ledger:nonprofit_mission:mission-loi-1].',
      citations: [{ kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-loi-1' }],
    }),
  },
  {
    sectionKey: 'program_summary',
    text: JSON.stringify({
      content:
        'Our After-School Mentoring program reaches 200 students across four sites [program:program-loi-1].',
      citations: [{ kind: 'program', programId: 'program-loi-1' }],
    }),
  },
  {
    sectionKey: 'request',
    text: JSON.stringify({
      content:
        'We request support within the stated funding range of 25000 to 100000 [opportunity:opp-loi-full].',
      citations: [{ kind: 'opportunity', opportunityId: FULL_OPPORTUNITY_ID }],
    }),
  },
  {
    sectionKey: 'org_capacity',
    text: JSON.stringify({
      content: '92 of 100 mentored students graduated on time [outcome:outcome-loi-1].',
      citations: [{ kind: 'outcome', outcomeId: 'outcome-loi-1' }],
    }),
  },
];

/** Full-context golden case: a complete, citable pack yields a completed cited LOI. */
export const loiFromFullContext: LoiDraftGoldenCase = {
  name: 'loiFromFullContext',
  message: message('generate an LOI for this grant'),
  session: SESSION,
  opportunityId: FULL_OPPORTUNITY_ID,
  sourcePack: FULL_PACK,
  scriptedReplies: FULL_REPLIES,
  expectedStatus: 'completed',
  expectedCitedClaimKinds: ['ledger', 'program', 'outcome', 'opportunity'],
};

// ─── Fixture 2: abstain on an empty org ──────────────────────────────────────

const EMPTY_OPPORTUNITY_ID = 'opp-loi-empty';

/** A funder is present but the org has NO citable source, so the skill abstains. */
const EMPTY_PACK: LoiDraftSourcePack = {
  funder: {
    origin: 'opportunity',
    label: 'The Example Foundation',
    snippet: 'Youth Opportunity Grant. Funding range: 25000 to 100000.',
    citation: { kind: 'opportunity', opportunityId: EMPTY_OPPORTUNITY_ID },
  },
  ledger: [],
  programs: [],
  outcomes: [],
  chunks: [],
};

/** Empty-org golden case: a funder with no citable org source abstains, no letter. */
export const abstainOnEmptyOrg: LoiDraftGoldenCase = {
  name: 'abstainOnEmptyOrg',
  message: message('write a letter of inquiry for this grant'),
  session: SESSION,
  opportunityId: EMPTY_OPPORTUNITY_ID,
  sourcePack: EMPTY_PACK,
  scriptedReplies: [],
  expectedStatus: 'abstained',
  expectedCitedClaimKinds: [],
};

/** All golden cases, for a suite that iterates them. */
export const LOI_DRAFT_GOLDEN_CASES: readonly LoiDraftGoldenCase[] = [
  loiFromFullContext,
  abstainOnEmptyOrg,
];
