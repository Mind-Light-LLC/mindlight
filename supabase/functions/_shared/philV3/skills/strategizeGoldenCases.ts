/**
 * Phil strategize golden eval fixtures (Edge / Deno runtime).
 *
 * Two pure data fixtures the Deno suite consumes (no `phil:eval` runner rewire;
 * that is out of scope per the story), mirroring `assistGoldenCases.ts`:
 *   - `suggestFromSnapshot`: a populated snapshot (org + active program + mission
 *     ledger) plus a scripted cognize outlook whose top suggested action targets
 *     the loaded program, plus a scripted provider reply citing the real driver
 *     ids inline, expecting a `completed`, cited outlook carrying program /
 *     ledger citation kinds.
 *   - `abstainOnEmptySnapshot`: an empty snapshot (no org, no programs, no ledger)
 *     and an empty outlook, expecting an `abstained` envelope and zero fabricated
 *     suggestions.
 *
 * Each fixture carries the inbound `message`, the `session`, the scripted
 * `perceived` snapshot the fake perceive port returns, the scripted `outlook` the
 * fake cognize port returns, the scripted provider reply (so the suite needs no
 * live LLM), the `expectedStatus`, and the `expectedCitedClaimKinds`. Pure data;
 * no I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { PhilV3CitationKind } from '../citation.ts';
import type { SkillMessage, SkillSession } from './types.ts';
import type { StrategicOutlook, StrategizePerceived } from './strategize.io.ts';
import { createEmptySnapshot, type WorldModelSnapshot } from '../../world-model/domain/snapshot.ts';
import {
  deriveOrganizationFlags,
  type Organization,
} from '../../world-model/domain/organization.ts';
import type { Program } from '../../world-model/domain/program.ts';
import { recomputeOrgRollup } from '../../world-model/state/rollups.ts';
import { buildCrossPillarRollup } from '../../world-model/domain/crossPillarRollup.ts';

/** One pure strategize golden fixture. */
export interface StrategizeGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  /** The snapshot + ledger snippets the fake perceive port returns. */
  perceived: StrategizePerceived;
  /** The strategic outlook the fake cognize port returns. */
  outlook: StrategicOutlook;
  /** The raw provider reply text (JSON with inline `[kind:ref]` markers) the fake returns. */
  scriptedReply: string;
  /** Expected terminal envelope status. */
  expectedStatus: 'completed' | 'abstained';
  /** The citation kinds the surviving cited outlook is expected to carry. */
  expectedCitedClaimKinds: PhilV3CitationKind[];
}

const NONPROFIT_ID = 'np-strategize-golden';
const SESSION: SkillSession = {
  id: 'strategize-session-1',
  nonprofitId: NONPROFIT_ID,
  channel: 'web',
};

function message(text: string): SkillMessage {
  return {
    userId: 'user-strategize-golden',
    nonprofitId: NONPROFIT_ID,
    channel: 'web',
    sessionToken: 'tok-strategize-golden',
    text,
    receivedAt: new Date(0).toISOString(),
  };
}

const ISO = new Date(0).toISOString();
const PROGRAM_ID = 'program-strategize-1';
const MISSION_ROW_ID = 'mission-strategize-1';

// ─── Fixture 1: a populated snapshot grounds a cited strategic suggestion ─────

const GOLDEN_ORG: Organization = {
  id: NONPROFIT_ID,
  createdAt: ISO,
  updatedAt: ISO,
  name: 'Harbor Light Services',
  ein: '98-7654321',
  mission: 'We provide stable housing support for families in transition.',
  tagline: null,
  description: null,
  issue: null,
  solution: null,
  category: 'Human Services',
  location: 'Oregon',
  geo: null,
  websiteUrl: null,
  planType: 'free',
  subscriptionStatus: null,
  publicContextEnabled: true,
  annualBudget: null,
  fiscalYearEnd: null,
  foundedYear: 2012,
  qualityScore: null,
  isPriority: false,
  status: 'active',
};

const GOLDEN_PROGRAM: Program = {
  id: PROGRAM_ID,
  createdAt: ISO,
  updatedAt: ISO,
  nonprofitId: NONPROFIT_ID,
  name: 'Rapid Rehousing',
  description: 'Short-term rental assistance and case management for 80 families a year.',
  status: 'active',
  budget: 120000,
  focusArea: 'housing',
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

const POPULATED_PERCEIVED: StrategizePerceived = {
  snapshot: buildPopulatedSnapshot(),
  ledgerSnippets: {
    ledger: [
      {
        snippet: 'We provide stable housing support for families in transition.',
        citation: { kind: 'ledger', table: 'nonprofit_mission', rowId: MISSION_ROW_ID },
      },
    ],
    outcomes: [],
  },
};

/**
 * A scripted outlook whose top suggested action targets the loaded program, so
 * its driver is a live `program` handle, and a sector-baseline grant prediction
 * surfaced honestly. This is what the FAKE cognize port returns.
 */
const POPULATED_OUTLOOK: StrategicOutlook = {
  nonprofitId: NONPROFIT_ID,
  suggestedActions: [
    {
      name: 'Submit grant for Rapid Rehousing',
      category: 'grant_application',
      rationale: 'Rapid Rehousing has no active grant applications, a funding gap.',
      goalDelta: 0.08,
      riskLevel: 'low',
      estimatedEffort: 40,
      drivers: [{ kind: 'program', programId: PROGRAM_ID }],
    },
  ],
  predictions: [
    {
      domain: 'grant_outcomes',
      label: 'Grant Award Probability',
      estimate: 0.27,
      dataSufficiency: 'insufficient',
      sectorBaseline: true,
      interpretation: 'Sector average: about 27 percent grant success rate. No org history yet.',
    },
  ],
  rationale: 'This 1-step plan focuses on closing a funding gap for an active program.',
  confidence: 'moderate',
  dataSufficiency: 'insufficient',
};

/**
 * A scripted reply citing the real driver id inline. The skill keeps a sentence
 * only when its `[kind:ref]` marker resolves to a live, in-context driver, so the
 * program-grounded suggestion survives and the outlook completes. The prediction
 * is restated as honest framing and is not cited.
 */
const POPULATED_REPLY = JSON.stringify({
  summary:
    'Focus on submitting a grant for Rapid Rehousing to close its funding gap [program:program-strategize-1]. ' +
    'Grant award probability is about 27 percent on a sector baseline.',
  citations: [{ kind: 'program', programId: PROGRAM_ID }],
});

/** Populated-snapshot golden case: a strategic intent yields a completed cited outlook. */
export const suggestFromSnapshot: StrategizeGoldenCase = {
  name: 'suggestFromSnapshot',
  message: message('what should I focus on next'),
  session: SESSION,
  perceived: POPULATED_PERCEIVED,
  outlook: POPULATED_OUTLOOK,
  scriptedReply: POPULATED_REPLY,
  expectedStatus: 'completed',
  expectedCitedClaimKinds: ['program'],
};

// ─── Fixture 2: an empty snapshot abstains (no fabricated suggestion) ─────────

const EMPTY_PERCEIVED: StrategizePerceived = {
  snapshot: createEmptySnapshot(NONPROFIT_ID),
  ledgerSnippets: { ledger: [], outcomes: [] },
};

const EMPTY_OUTLOOK: StrategicOutlook = {
  nonprofitId: NONPROFIT_ID,
  suggestedActions: [],
  predictions: [],
  rationale: 'No high-value actions identified.',
  confidence: 'low',
  dataSufficiency: 'insufficient',
};

/**
 * Even if a stray model reply existed, the empty snapshot means there is no basis
 * to ground a suggestion, so the skill abstains BEFORE the provider call. The
 * scripted reply is the degrade-style sentence; it is never reached.
 */
const EMPTY_REPLY = JSON.stringify({
  summary: 'I do not have a grounded suggestion.',
  citations: [],
});

/** Empty-snapshot golden case: nothing grounds, so the skill abstains and fabricates nothing. */
export const abstainOnEmptySnapshot: StrategizeGoldenCase = {
  name: 'abstainOnEmptySnapshot',
  message: message('what do you suggest'),
  session: SESSION,
  perceived: EMPTY_PERCEIVED,
  outlook: EMPTY_OUTLOOK,
  scriptedReply: EMPTY_REPLY,
  expectedStatus: 'abstained',
  expectedCitedClaimKinds: [],
};

/** Both golden cases, for a suite that iterates them. */
export const STRATEGIZE_GOLDEN_CASES: readonly StrategizeGoldenCase[] = [
  suggestFromSnapshot,
  abstainOnEmptySnapshot,
];
