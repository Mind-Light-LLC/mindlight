/**
 * Phil campaign_draft golden eval fixtures (Edge / Deno runtime).
 *
 * Two pure data fixtures the Deno suite consumes (no `phil:eval` runner rewire;
 * that is out of scope per the story), mirroring `grantDraftGoldenCases.ts` and
 * `buildCardGoldenCases.ts`:
 *   - `draftFromCampaignAndLedger`: a populated pack (campaign framing + mission +
 *     a program + an outcome) plus a scripted reply that cites real pack ids
 *     inline, expecting a `completed` campaign card carrying the surviving ledger /
 *     program / outcome citations.
 *   - `abstainOnEmptyContext`: a pack with the campaign framing but NO citable
 *     ledger / program / outcome / chunk source, expecting an `abstained` envelope
 *     and NO card. The campaign framing alone is never a basis for org-impact claims.
 *
 * Each fixture carries the inbound `message`, the `session`, the scripted
 * `sourcePack` the fake port returns, the scripted provider `reply` (so the suite
 * needs no live LLM), the `campaignId` (the turn ctx), the `expectedStatus`, and
 * the `expectedCitedClaimKinds`. Pure data; no I/O, no provider, no DB, no `any`.
 * No em dashes.
 */

import type { PhilV3CitationKind } from '../citation.ts';
import type { SkillMessage, SkillSession } from './types.ts';
import type { CampaignDraftSourcePack } from './campaignDraft.io.ts';

/** One pure campaign_draft golden fixture. */
export interface CampaignDraftGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  /** Campaign id threaded into the turn ctx.extra. */
  campaignId: string;
  /** The source pack the fake port returns for this fixture. */
  sourcePack: CampaignDraftSourcePack;
  /** The raw provider reply text (strict JSON) the fake provider returns. */
  scriptedReply: string;
  /** Expected terminal envelope status. */
  expectedStatus: 'completed' | 'abstained';
  /** The citation kinds the surviving campaign card is expected to carry. */
  expectedCitedClaimKinds: PhilV3CitationKind[];
}

const NONPROFIT_ID = 'np-campaign-golden';
const SESSION: SkillSession = {
  id: 'campaign-golden-session-1',
  nonprofitId: NONPROFIT_ID,
  channel: 'web',
};

function message(text: string): SkillMessage {
  return {
    userId: 'user-campaign-golden',
    nonprofitId: NONPROFIT_ID,
    channel: 'web',
    sessionToken: 'tok-campaign-golden',
    text,
    receivedAt: new Date(0).toISOString(),
  };
}

// ─── Fixture 1: draft from a campaign + Ledger ───────────────────────────────

const FULL_CAMPAIGN_ID = 'campaign-golden-full';

const FULL_PACK: CampaignDraftSourcePack = {
  campaign: {
    campaignId: FULL_CAMPAIGN_ID,
    name: 'After-School Mentoring Annual Fund',
    description: 'Our year-end push to fund a full year of mentoring.',
    goal: 50000,
    raised: 12000,
    impactStatement: 'Every gift keeps a student paired with a mentor.',
    targetAudience: 'Past donors and program families',
    campaignType: 'annual-fund',
    status: 'draft',
  },
  ledger: [
    {
      snippet: 'We expand access to youth mentoring for at-risk youth in California.',
      citation: { kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-campaign-1' },
    },
    {
      snippet: 'Mentorship programs pairing students with trained adult mentors.',
      citation: { kind: 'ledger', table: 'nonprofit_pillars', rowId: 'pillar-campaign-1' },
    },
  ],
  programs: [
    {
      programId: 'program-campaign-1',
      name: 'After-School Mentoring',
      snippet: 'Weekly mentoring sessions serving 200 students across 4 sites.',
      citation: { kind: 'program', programId: 'program-campaign-1' },
    },
  ],
  outcomes: [
    {
      outcomeId: 'outcome-campaign-1',
      snippet: 'Graduation rate: 92 of 100 mentored students graduated on time.',
      citation: { kind: 'outcome', outcomeId: 'outcome-campaign-1' },
    },
  ],
  chunks: [],
};

/**
 * A scripted reply that cites real pack ids inline. The skill keeps a narrative
 * sentence only when its `[kind:...]` marker resolves to a live, declared pack
 * citation, so the ledger / program / outcome sentences ground and the campaign
 * card completes carrying those citations.
 */
const FULL_REPLY = JSON.stringify({
  title: 'Keep a Student Paired With a Mentor',
  narrative:
    'We expand access to youth mentoring for at-risk youth in California [ledger:nonprofit_mission:mission-campaign-1]. ' +
    'Our After-School Mentoring program serves 200 students across four sites [program:program-campaign-1]. ' +
    '92 of 100 mentored students graduated on time [outcome:outcome-campaign-1].',
  ask: 'Give 50 dollars today to fund a year of mentoring for one student.',
  ctas: ['Give today', 'Share this campaign'],
  citations: [
    { kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-campaign-1' },
    { kind: 'program', programId: 'program-campaign-1' },
    { kind: 'outcome', outcomeId: 'outcome-campaign-1' },
  ],
});

/** Full-pack golden case: a complete, citable pack yields a completed cited campaign card. */
export const draftFromCampaignAndLedger: CampaignDraftGoldenCase = {
  name: 'draftFromCampaignAndLedger',
  message: message('draft a fundraising campaign for our after-school program'),
  session: SESSION,
  campaignId: FULL_CAMPAIGN_ID,
  sourcePack: FULL_PACK,
  scriptedReply: FULL_REPLY,
  expectedStatus: 'completed',
  expectedCitedClaimKinds: ['ledger', 'program', 'outcome'],
};

// ─── Fixture 2: abstain on an empty context ──────────────────────────────────

const EMPTY_CAMPAIGN_ID = 'campaign-golden-empty';

/**
 * The campaign framing is present, but the org has NO citable ledger / program /
 * outcome / chunk source, so the skill abstains BEFORE drafting an org-impact
 * claim and never emits a card. The scripted reply is never reached.
 */
const EMPTY_PACK: CampaignDraftSourcePack = {
  campaign: {
    campaignId: EMPTY_CAMPAIGN_ID,
    name: 'New Campaign',
    description: 'A brand new campaign with no org data yet.',
    goal: 10000,
    raised: 0,
    impactStatement: null,
    targetAudience: null,
    campaignType: 'annual-fund',
    status: 'draft',
  },
  ledger: [],
  programs: [],
  outcomes: [],
  chunks: [],
};

/** An unreached scripted reply (the empty-context gate abstains before drafting). */
const EMPTY_REPLY = JSON.stringify({ title: '', narrative: '', ask: '', ctas: [], citations: [] });

/** Empty-context golden case: campaign framing but no citable source abstains, no card. */
export const abstainOnEmptyContext: CampaignDraftGoldenCase = {
  name: 'abstainOnEmptyContext',
  message: message('write a fundraising campaign for our new appeal'),
  session: SESSION,
  campaignId: EMPTY_CAMPAIGN_ID,
  sourcePack: EMPTY_PACK,
  scriptedReply: EMPTY_REPLY,
  expectedStatus: 'abstained',
  expectedCitedClaimKinds: [],
};

/** Both golden cases, for a suite that iterates them. */
export const CAMPAIGN_DRAFT_GOLDEN_CASES: readonly CampaignDraftGoldenCase[] = [
  draftFromCampaignAndLedger,
  abstainOnEmptyContext,
];
