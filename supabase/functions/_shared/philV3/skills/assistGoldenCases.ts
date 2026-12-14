/**
 * Phil assist golden eval fixtures (Edge / Deno runtime).
 *
 * Two pure data fixtures the Deno suite consumes (no `phil:eval` runner rewire;
 * that is out of scope per the story), mirroring `grantDraftGoldenCases.ts`:
 *   - `answerFromSnapshotAndChunks`: a populated snapshot (org + mission + program
 *     + outcome) plus a recency chunk, with a scripted provider reply that cites
 *     real context ids inline, expecting a `completed`, cited answer carrying
 *     ledger / program / outcome / chunk citation kinds.
 *   - `abstainOnEmptyContext`: an empty snapshot (no org, no ledger, no programs)
 *     and no chunks, expecting an `abstained` envelope and NO hallucinated facts.
 *
 * Each fixture carries the inbound `message`, the `session`, the scripted
 * `perceived` snapshot the fake perceive port returns, the scripted `chunks` the
 * fake retrieval port returns, the scripted provider reply (so the suite needs no
 * live LLM), the `expectedStatus`, and the `expectedCitedClaimKinds`. Pure data;
 * no I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { PhilV3CitationKind } from '../citation.ts';
import type { SkillMessage, SkillSession } from './types.ts';
import type { AssistChunkHit, PerceiveSnapshot } from './assist.io.ts';
import { createEmptySnapshot, type WorldModelSnapshot } from '../../world-model/domain/snapshot.ts';
import {
  deriveOrganizationFlags,
  type Organization,
} from '../../world-model/domain/organization.ts';
import type { Program } from '../../world-model/domain/program.ts';
import { recomputeOrgRollup } from '../../world-model/state/rollups.ts';
import { buildCrossPillarRollup } from '../../world-model/domain/crossPillarRollup.ts';

/** One pure assist golden fixture. */
export interface AssistGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  /** The snapshot + ledger snippets the fake perceive port returns. */
  perceived: PerceiveSnapshot;
  /** The chunk hits the fake retrieval port returns. */
  chunks: AssistChunkHit[];
  /** The raw provider reply text (JSON with inline `[kind:ref]` markers) the fake returns. */
  scriptedReply: string;
  /** Expected terminal envelope status. */
  expectedStatus: 'completed' | 'abstained';
  /** The citation kinds the surviving cited answer is expected to carry. */
  expectedCitedClaimKinds: PhilV3CitationKind[];
}

const NONPROFIT_ID = 'np-assist-golden';
const SESSION: SkillSession = { id: 'assist-session-1', nonprofitId: NONPROFIT_ID, channel: 'web' };

function message(text: string): SkillMessage {
  return {
    userId: 'user-assist-golden',
    nonprofitId: NONPROFIT_ID,
    channel: 'web',
    sessionToken: 'tok-assist-golden',
    text,
    receivedAt: new Date(0).toISOString(),
  };
}

const ISO = new Date(0).toISOString();

// ─── Fixture 1: a populated snapshot grounds a cited answer ──────────────────

const GOLDEN_ORG: Organization = {
  id: NONPROFIT_ID,
  createdAt: ISO,
  updatedAt: ISO,
  name: 'Bright Futures Mentoring',
  ein: '12-3456789',
  mission: 'We expand access to youth mentoring for at-risk youth in California.',
  tagline: null,
  description: null,
  issue: null,
  solution: null,
  category: 'Education',
  location: 'California',
  geo: null,
  websiteUrl: null,
  planType: 'free',
  subscriptionStatus: null,
  publicContextEnabled: true,
  annualBudget: null,
  fiscalYearEnd: null,
  foundedYear: 2015,
  qualityScore: null,
  isPriority: false,
  status: 'active',
};

const GOLDEN_PROGRAM: Program = {
  id: 'program-assist-1',
  createdAt: ISO,
  updatedAt: ISO,
  nonprofitId: NONPROFIT_ID,
  name: 'After-School Mentoring',
  description: 'Weekly mentoring sessions serving 200 students across four sites.',
  status: 'active',
  budget: null,
  focusArea: null,
  startDate: null,
  endDate: null,
};

/** Build the populated snapshot with the existing world-model builders (not a new shape). */
function buildPopulatedSnapshot(): WorldModelSnapshot {
  const snapshot = createEmptySnapshot(NONPROFIT_ID);
  snapshot.organization = GOLDEN_ORG;
  snapshot.organizationFlags = deriveOrganizationFlags(GOLDEN_ORG);
  snapshot.loaded.add('organization');
  snapshot.programs = [GOLDEN_PROGRAM];
  snapshot.loaded.add('programs');
  snapshot.orgRollup = recomputeOrgRollup(snapshot);
  snapshot.crossPillarRollup = buildCrossPillarRollup(snapshot);
  return snapshot;
}

const POPULATED_PERCEIVED: PerceiveSnapshot = {
  snapshot: buildPopulatedSnapshot(),
  ledgerSnippets: {
    ledger: [
      {
        snippet: 'We expand access to youth mentoring for at-risk youth in California.',
        citation: { kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-assist-1' },
      },
    ],
    outcomes: [
      {
        snippet: 'Graduation rate: 92 of 100 mentored students graduated on time.',
        citation: { kind: 'outcome', outcomeId: 'outcome-assist-1' },
      },
    ],
  },
};

const POPULATED_CHUNKS: AssistChunkHit[] = [
  {
    chunkId: 'chunk-assist-1',
    sourceKind: 'mission',
    contentText: 'An independent survey found 88 percent of mentees reported improved confidence.',
    score: 0.9,
  },
];

/**
 * A scripted reply citing real context ids inline. The skill keeps a sentence
 * only when its `[kind:ref]` marker resolves to a live, in-context citation, so
 * all four kinds ground and the answer completes.
 */
const POPULATED_REPLY = JSON.stringify({
  answer:
    'Bright Futures Mentoring expands access to youth mentoring for at-risk youth in California [ledger:nonprofit_mission:mission-assist-1]. ' +
    'Its After-School Mentoring program serves 200 students across four sites [program:program-assist-1]. ' +
    '92 of 100 mentored students graduated on time [outcome:outcome-assist-1]. ' +
    'An independent survey found 88 percent reported improved confidence [chunk:chunk-assist-1].',
  citations: [
    { kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-assist-1' },
    { kind: 'program', programId: 'program-assist-1' },
    { kind: 'outcome', outcomeId: 'outcome-assist-1' },
    { kind: 'chunk', chunkId: 'chunk-assist-1', score: 0.9 },
  ],
});

/** Populated-snapshot golden case: a grounded question yields a completed cited answer. */
export const answerFromSnapshotAndChunks: AssistGoldenCase = {
  name: 'answerFromSnapshotAndChunks',
  message: message('what does our organization do and what have we achieved'),
  session: SESSION,
  perceived: POPULATED_PERCEIVED,
  chunks: POPULATED_CHUNKS,
  scriptedReply: POPULATED_REPLY,
  expectedStatus: 'completed',
  expectedCitedClaimKinds: ['ledger', 'program', 'outcome', 'chunk'],
};

// ─── Fixture 2: an empty context abstains (no hallucination) ─────────────────

const EMPTY_PERCEIVED: PerceiveSnapshot = {
  snapshot: createEmptySnapshot(NONPROFIT_ID),
  ledgerSnippets: { ledger: [], outcomes: [] },
};

/**
 * Even if a stray model reply existed, the empty context means there is no
 * citable source, so the skill abstains BEFORE the provider call. The scripted
 * reply is the degrade-style sentence; it is never reached.
 */
const EMPTY_REPLY = JSON.stringify({
  answer: 'I do not have that information.',
  citations: [],
});

/** Empty-context golden case: nothing grounds, so the skill abstains and hallucinates nothing. */
export const abstainOnEmptyContext: AssistGoldenCase = {
  name: 'abstainOnEmptyContext',
  message: message('what is our annual budget'),
  session: SESSION,
  perceived: EMPTY_PERCEIVED,
  chunks: [],
  scriptedReply: EMPTY_REPLY,
  expectedStatus: 'abstained',
  expectedCitedClaimKinds: [],
};

// ─── Fixture 3: a capability / meta question is ANSWERED (no org fact) ────────

/**
 * A scripted capability reply with NO `[kind:ref]` marker and no org-specific
 * fact. The classifier routes "what would you help our team with today?" to the
 * `capability` class, so the skill answers from the curated capability
 * description BEFORE any perceive read and emits a completed draft asserting NO
 * org claim (empty assertedClaims + citations). The reply mirrors the 2026-07-31
 * founder standard the prompts now enforce: a concrete action menu (verb plus
 * workspace object), never a mission pitch (prod's vague identity pitch is
 * gated red by the honest bar's capability case and prompt-contract leg).
 */
const CAPABILITY_REPLY = JSON.stringify({
  answer:
    'Today I can draft answers for a grant application you are working on, set up a ' +
    'program workspace, create an event, categorize your expenses, or prepare a donor ' +
    'brief. Pick one and I will start, or ask me an org-specific question whenever you ' +
    'want details about your organization.',
});

/** Capability golden case: a capability / meta question completes with no org claim. */
export const answerCapabilityQuestion: AssistGoldenCase = {
  name: 'answerCapabilityQuestion',
  message: message('what would you help our team with today?'),
  session: SESSION,
  perceived: EMPTY_PERCEIVED,
  chunks: [],
  scriptedReply: CAPABILITY_REPLY,
  expectedStatus: 'completed',
  expectedCitedClaimKinds: [],
};

// ─── Fixture 4: a general how-it-works question is ANSWERED (no org fact) ─────

/**
 * A scripted general reply with NO `[kind:ref]` marker and no org-specific fact.
 * The classifier routes "how do grant deadlines generally work?" to the `general`
 * class, so the skill answers from general knowledge and emits a completed draft
 * asserting NO org claim.
 */
const GENERAL_REPLY = JSON.stringify({
  answer:
    'Grant deadlines are dates by which a funder must receive a complete application, and ' +
    'they are usually fixed and strictly enforced, so applicants typically work backward from ' +
    'the deadline to gather documents and reviews. Ask me an org-specific question if you want ' +
    'details about your own deadlines.',
});

/** General golden case: a general how-it-works question completes with no org claim. */
export const answerGeneralQuestion: AssistGoldenCase = {
  name: 'answerGeneralQuestion',
  message: message('how do grant deadlines generally work?'),
  session: SESSION,
  perceived: EMPTY_PERCEIVED,
  chunks: [],
  scriptedReply: GENERAL_REPLY,
  expectedStatus: 'completed',
  expectedCitedClaimKinds: [],
};

/** All golden cases, for a suite that iterates them. */
export const ASSIST_GOLDEN_CASES: readonly AssistGoldenCase[] = [
  answerFromSnapshotAndChunks,
  abstainOnEmptyContext,
  answerCapabilityQuestion,
  answerGeneralQuestion,
];
