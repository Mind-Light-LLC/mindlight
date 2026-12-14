/**
 * Phil appeal_draft golden eval fixtures (Edge / Deno runtime).
 *
 * Three pure data fixtures the Deno suite consumes (a FAKE provider drives the run;
 * no live model):
 *   - `groundedAppeal`: mission + an outcome source, a provider reply that cites them
 *     -> a grounded appeal with surviving citations.
 *   - `ungroundedReply`: sources present, but a provider reply that cites nothing
 *     valid -> cite-or-strip drops it and the skill abstains.
 *   - `emptyGrounding`: no sources -> the skill abstains before any provider call.
 *
 * Pure data; no I/O, no live provider, no DB, no `any`. No em dashes.
 */

import type { SkillMessage, SkillSession } from './types.ts';
import type { AppealGrounding } from './appealDraft.port.ts';

/** One pure appeal_draft golden fixture. */
export interface AppealDraftGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  nonprofitId: string;
  /** The grounding the fake port returns. */
  grounding: AppealGrounding;
  /** The JSON text the fake provider returns (empty string = provider error path). */
  providerReply: string;
  /** Whether a grounded appeal (not an abstain) is expected. */
  expectsAppeal: boolean;
}

const SESSION: SkillSession = { id: 'appeal-session-1', nonprofitId: 'np-golden', channel: 'web' };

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

const GROUNDING: AppealGrounding = {
  orgName: 'Bright Futures',
  sources: [
    {
      key: 'mission',
      snippet: 'We help first-generation students reach college.',
      citation: { kind: 'ledger', table: 'nonprofit_mission', rowId: 'mission-1' },
    },
    {
      key: 'outcome:out-1',
      snippet: '118 students served against a target of 100.',
      citation: { kind: 'outcome', outcomeId: 'out-1' },
    },
  ],
};

// ─── Fixture 1: grounded appeal ──────────────────────────────────────────────

export const groundedAppeal: AppealDraftGoldenCase = {
  name: 'groundedAppeal',
  message: message('draft a fundraising appeal for our supporters'),
  session: SESSION,
  nonprofitId: 'np-golden',
  grounding: GROUNDING,
  providerReply: JSON.stringify({
    body: 'Because of your support, Bright Futures helped 118 students reach college this year. Your gift keeps that door open.',
    citedKeys: ['mission', 'outcome:out-1'],
  }),
  expectsAppeal: true,
};

// ─── Fixture 2: ungrounded reply (cite-or-strip drops it) ────────────────────

export const ungroundedReply: AppealDraftGoldenCase = {
  name: 'ungroundedReply',
  message: message('draft an annual appeal'),
  session: SESSION,
  nonprofitId: 'np-golden',
  grounding: GROUNDING,
  providerReply: JSON.stringify({
    body: 'We are the best charity in the state and everyone loves us.',
    citedKeys: ['not-a-real-key'],
  }),
  expectsAppeal: false,
};

// ─── Fixture 3: empty grounding ──────────────────────────────────────────────

export const emptyGrounding: AppealDraftGoldenCase = {
  name: 'emptyGrounding',
  message: message('draft a fundraising appeal'),
  session: SESSION,
  nonprofitId: 'np-golden',
  grounding: { orgName: 'New Org', sources: [] },
  providerReply: '',
  expectsAppeal: false,
};

/** All three golden cases, for a suite that iterates them. */
export const APPEAL_DRAFT_GOLDEN_CASES: readonly AppealDraftGoldenCase[] = [
  groundedAppeal,
  ungroundedReply,
  emptyGrounding,
];
