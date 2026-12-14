/**
 * Phil grant_submit golden eval fixtures (Edge / Deno runtime).
 *
 * Two pure data fixtures the Deno suite consumes (no `phil:eval` runner rewire;
 * that is out of scope per the story):
 *   - `submitWhenApproved`: both approval columns set, status `saved`, expecting the
 *     submit gate `approved` and (when driven through the action `commit()`) exactly
 *     one write transitioning the row to `submitted`.
 *   - `refuseWhenNotApproved`: approval columns NULL, expecting gate `not_approved`,
 *     an abstain / refuse, and zero writes.
 *
 * Each fixture carries the inbound `message`, the `session`, the loaded
 * `GrantSubmitRow` the fake port returns, the requested `applicationId` (the turn
 * ctx), and the `expectedGate`. Pure data; no I/O, no provider, no DB, no `any`. No
 * em dashes.
 */

import type { SkillMessage, SkillSession } from './types.ts';
import type { GrantSubmitRow, SubmitGateDecision } from './grantSubmit.io.ts';

/** One pure grant_submit golden fixture. */
export interface GrantSubmitGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  /** Application id threaded into the turn ctx.extra. */
  applicationId: string;
  /** The gate-column row the fake port returns for this fixture. */
  row: GrantSubmitRow;
  /** Expected pure gate decision kind. */
  expectedGate: SubmitGateDecision['kind'];
  /** Whether a write (status transition) is expected when driven through the action. */
  expectsWrite: boolean;
}

const SESSION: SkillSession = { id: 'submit-session-1', nonprofitId: 'np-golden', channel: 'web' };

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

// ─── Fixture 1: submit when approved ─────────────────────────────────────────

const APPROVED_APPLICATION_ID = 'app-submit-approved';

const APPROVED_ROW: GrantSubmitRow = {
  applicationId: APPROVED_APPLICATION_ID,
  status: 'saved',
  approvedByUser: 'approver-user-1',
  approvedAt: new Date(0).toISOString(),
  submittedDate: null,
  philDraftedAt: new Date(0).toISOString(),
};

/** Approved golden case: both approval columns set + not submitted -> gate approved -> one write. */
export const submitWhenApproved: GrantSubmitGoldenCase = {
  name: 'submitWhenApproved',
  message: message('submit the grant application'),
  session: SESSION,
  applicationId: APPROVED_APPLICATION_ID,
  row: APPROVED_ROW,
  expectedGate: 'approved',
  expectsWrite: true,
};

// ─── Fixture 2: refuse when not approved ─────────────────────────────────────

const NOT_APPROVED_APPLICATION_ID = 'app-submit-unapproved';

const NOT_APPROVED_ROW: GrantSubmitRow = {
  applicationId: NOT_APPROVED_APPLICATION_ID,
  status: 'saved',
  approvedByUser: null,
  approvedAt: null,
  submittedDate: null,
  philDraftedAt: new Date(0).toISOString(),
};

/** Not-approved golden case: approval columns NULL -> gate not_approved -> abstain, no write. */
export const refuseWhenNotApproved: GrantSubmitGoldenCase = {
  name: 'refuseWhenNotApproved',
  message: message('submit the grant application'),
  session: SESSION,
  applicationId: NOT_APPROVED_APPLICATION_ID,
  row: NOT_APPROVED_ROW,
  expectedGate: 'not_approved',
  expectsWrite: false,
};

/** Both golden cases, for a suite that iterates them. */
export const GRANT_SUBMIT_GOLDEN_CASES: readonly GrantSubmitGoldenCase[] = [
  submitWhenApproved,
  refuseWhenNotApproved,
];
