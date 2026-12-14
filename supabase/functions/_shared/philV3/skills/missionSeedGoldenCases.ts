/**
 * Phil mission_seed golden eval fixtures (Edge / Deno runtime).
 *
 * Two pure data fixtures the Deno suite consumes (no `phil:eval` runner rewire; that
 * is out of scope per the story):
 *   - `seedFromFoundation`: a `foundation_profiles` 990-PF row is present, expecting
 *     the source gate `seedable` (foundation), a staged draft whose surviving fields
 *     all carry `foundation` citations, and (when driven through the action `commit()`)
 *     a Ledger content-table write that fires the revision trigger.
 *   - `seedAbstainNoSource`: no foundation row AND no user context, expecting the gate
 *     `abstain`, an `abstained` draft (zero citations, zero asserted claims), and zero
 *     writes.
 *
 * Each fixture carries the inbound `message`, the `session`, the optional `userContext`
 * (the turn ctx), the loaded `FoundationSourceRow` the fake port returns (or null), the
 * `expectedGate`, and `expectsWrite`. Pure data; no I/O, no provider, no DB, no `any`.
 * No em dashes.
 */

import type { SkillMessage, SkillSession } from './types.ts';
import type { FoundationSourceRow, SeedGateDecision } from './missionSeed.io.ts';

/** One pure mission_seed golden fixture. */
export interface MissionSeedGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  /** Optional verbatim user statement threaded into the turn ctx.extra.userContext. */
  userContext: string | null;
  /** The 990-PF row the fake port returns for this fixture (or null when absent). */
  foundation: FoundationSourceRow | null;
  /** Expected pure source-gate decision kind. */
  expectedGate: SeedGateDecision['kind'];
  /** Whether a Ledger write is expected when driven through the action. */
  expectsWrite: boolean;
}

const SESSION: SkillSession = { id: 'seed-session-1', nonprofitId: 'np-golden', channel: 'web' };

function message(text: string): SkillMessage {
  return {
    userId: 'user-golden',
    nonprofitId: 'np-golden',
    channel: 'web',
    sessionToken: 'msg-golden',
    text,
    receivedAt: new Date(0).toISOString(),
  };
}

// ─── Fixture 1: seed from a foundation 990-PF row ────────────────────────────

/** A canned `foundation_profiles` 990-PF row the fake port returns. */
export const GOLDEN_FOUNDATION_ROW: FoundationSourceRow = {
  id: 'fp-golden-1',
  ein: '123456789',
  name: 'Golden Family Foundation',
  totalGiving: 4200000,
  geographicFocus: ['California', 'Oregon'],
  topicAreas: ['Education', 'Youth Development'],
  granteeBudgetRange: '100k-500k',
  dataSource: 'propublica_990pf',
  last990Filed: '2025-05-15',
};

/** Seed-from-foundation golden case: a 990-PF row present -> gate seedable -> one write. */
export const seedFromFoundation: MissionSeedGoldenCase = {
  name: 'seedFromFoundation',
  message: message('seed the mission ledger from our public profile'),
  session: SESSION,
  userContext: null,
  foundation: GOLDEN_FOUNDATION_ROW,
  expectedGate: 'seedable',
  expectsWrite: true,
};

// ─── Fixture 2: abstain when there is no source ──────────────────────────────

/** Seed-abstain golden case: no foundation row, no user context -> gate abstain -> zero writes. */
export const seedAbstainNoSource: MissionSeedGoldenCase = {
  name: 'seedAbstainNoSource',
  message: message('seed the mission ledger for us'),
  session: SESSION,
  userContext: null,
  foundation: null,
  expectedGate: 'abstain',
  expectsWrite: false,
};

/** Both golden cases, for a suite that iterates them. */
export const MISSION_SEED_GOLDEN_CASES: readonly MissionSeedGoldenCase[] = [
  seedFromFoundation,
  seedAbstainNoSource,
];
