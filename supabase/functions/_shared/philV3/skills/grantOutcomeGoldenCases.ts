/**
 * Phil grant_outcome golden eval fixtures (Edge / Deno runtime).
 *
 * Three pure data fixtures the Deno suite consumes (no `phil:eval` runner rewire;
 * that is out of scope per the story):
 *   - `recordFundedWhenSubmitted`: status `submitted`, a funded human-confirmed input
 *     with an awarded amount + a measured program outcome, expecting the gate
 *     `recordable` and (when driven through the action `commit()`) exactly one
 *     decision write that NEVER sets status='awarded'.
 *   - `recordDeclinedWhenSubmitted`: status `submitted`, a declined human-confirmed
 *     input, expecting gate `recordable` and a decision write that sets
 *     status='declined' and leaves amount_awarded untouched.
 *   - `abstainWhenNotSubmitted`: status `saved`, expecting gate `not_submitted`, an
 *     abstain / refuse, and zero writes.
 *
 * Each fixture carries the inbound `message`, the `session`, the requested
 * `applicationId` (the turn ctx), the human-confirmed `confirmed` input, the loaded
 * `GrantOutcomeRow` the fake port returns, the `expectedGate`, and `expectsWrite`.
 * Pure data; no I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { SkillMessage, SkillSession } from './types.ts';
import type {
  GrantOutcomeConfirmedInput,
  GrantOutcomeRow,
  OutcomeGateDecision,
} from './grantOutcome.io.ts';

/** One pure grant_outcome golden fixture. */
export interface GrantOutcomeGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  /** Application id threaded into the turn ctx.extra. */
  applicationId: string;
  /** The human-confirmed decision threaded into the turn ctx.extra.confirmed. */
  confirmed: GrantOutcomeConfirmedInput;
  /** The gate-column row the fake port returns for this fixture. */
  row: GrantOutcomeRow;
  /** Expected pure gate decision kind. */
  expectedGate: OutcomeGateDecision['kind'];
  /** Whether a decision write is expected when driven through the action. */
  expectsWrite: boolean;
}

const SESSION: SkillSession = { id: 'outcome-session-1', nonprofitId: 'np-golden', channel: 'web' };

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

// ─── Fixture 1: record funded when submitted ─────────────────────────────────

const FUNDED_APPLICATION_ID = 'app-outcome-funded';

const SUBMITTED_ROW_FUNDED: GrantOutcomeRow = {
  applicationId: FUNDED_APPLICATION_ID,
  status: 'submitted',
  submittedDate: new Date(0).toISOString(),
};

/** Funded golden case: submitted row + funded human input -> gate recordable -> one write. */
export const recordFundedWhenSubmitted: GrantOutcomeGoldenCase = {
  name: 'recordFundedWhenSubmitted',
  message: message('record the grant outcome as funded'),
  session: SESSION,
  applicationId: FUNDED_APPLICATION_ID,
  confirmed: {
    outcome: 'funded',
    awardedAmount: 25000,
    decisionNotes: 'Funded at the requested level.',
    programOutcomes: [
      {
        programId: null,
        metricName: 'students served',
        metricTarget: 100,
        metricAchieved: 118,
        metricUnit: 'students',
        measurementPeriod: '[2026-01-01,2026-06-30)',
        notes: 'Exceeded the cohort target.',
      },
    ],
  },
  row: SUBMITTED_ROW_FUNDED,
  expectedGate: 'recordable',
  expectsWrite: true,
};

// ─── Fixture 2: record declined when submitted ───────────────────────────────

const DECLINED_APPLICATION_ID = 'app-outcome-declined';

const SUBMITTED_ROW_DECLINED: GrantOutcomeRow = {
  applicationId: DECLINED_APPLICATION_ID,
  status: 'submitted',
  submittedDate: new Date(0).toISOString(),
};

/** Declined golden case: submitted row + declined human input -> gate recordable -> one write. */
export const recordDeclinedWhenSubmitted: GrantOutcomeGoldenCase = {
  name: 'recordDeclinedWhenSubmitted',
  message: message('record the grant decision as declined'),
  session: SESSION,
  applicationId: DECLINED_APPLICATION_ID,
  confirmed: {
    outcome: 'declined',
    awardedAmount: null,
    decisionNotes: 'Not funded this cycle; reapply next round.',
    programOutcomes: [],
  },
  row: SUBMITTED_ROW_DECLINED,
  expectedGate: 'recordable',
  expectsWrite: true,
};

// ─── Fixture 3: abstain when not submitted ───────────────────────────────────

const NOT_SUBMITTED_APPLICATION_ID = 'app-outcome-saved';

const SAVED_ROW: GrantOutcomeRow = {
  applicationId: NOT_SUBMITTED_APPLICATION_ID,
  status: 'saved',
  submittedDate: null,
};

/** Not-submitted golden case: saved status -> gate not_submitted -> abstain, no write. */
export const abstainWhenNotSubmitted: GrantOutcomeGoldenCase = {
  name: 'abstainWhenNotSubmitted',
  message: message('record the grant outcome as funded'),
  session: SESSION,
  applicationId: NOT_SUBMITTED_APPLICATION_ID,
  confirmed: {
    outcome: 'funded',
    awardedAmount: 10000,
    decisionNotes: null,
    programOutcomes: [],
  },
  row: SAVED_ROW,
  expectedGate: 'not_submitted',
  expectsWrite: false,
};

/** All three golden cases, for a suite that iterates them. */
export const GRANT_OUTCOME_GOLDEN_CASES: readonly GrantOutcomeGoldenCase[] = [
  recordFundedWhenSubmitted,
  recordDeclinedWhenSubmitted,
  abstainWhenNotSubmitted,
];
