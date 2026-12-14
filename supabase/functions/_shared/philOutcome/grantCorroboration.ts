/**
 * Grant decision -> outcome corroboration input (Edge / Deno runtime).
 *
 * The grant-specific RECORD side of the continual learning loop: turns a
 * human-approved grant application that has been DECIDED (awarded / declined /
 * rejected) into an L2 `cross_source` outcome the phil-outcome-recorder can
 * write. The predicted side is what Phil expected at draft time (an award, with
 * the match score and the requested amount); the actual side is the realized
 * decision (the status, the awarded amount, and the decision date).
 *
 * The corroboration is L2 `cross_source` because the decision is confirmed by a
 * second, independent source (the funder's decision landing on the application
 * row) rather than a Phil self-claim.
 *
 * Governance gate: emit EXACTLY ONE. When a Phil work item drove the draft, gate
 * on `work_item_id`; otherwise gate on `grant_application_id` (the recorder then
 * requires the application exists, matches the nonprofit, and is human-approved).
 *
 * No `any`. Strict Deno.
 */

import type { RecordOutcomeInput } from './types.ts';
import { buildAttribution } from '../provenance/mod.ts';

/**
 * The facts a decided grant application carries into corroboration. Outcome
 * facts only; no PII. `workItemId` is present when a Phil work item drove the
 * draft (then it is the governance gate); otherwise the application id is.
 */
export interface GrantDecisionEvent {
  nonprofitId: string;
  applicationId: string;
  workItemId?: string;
  runId?: string;
  status: string;
  amountRequested?: number;
  amountAwarded?: number;
  matchScore?: number;
  decisionDate?: string;
  occurredAt: string;
}

/** The grant statuses that count as a final decision worth corroborating. */
export const DECIDED_GRANT_STATUSES = ['awarded', 'declined', 'rejected'] as const;

/** True when a status is one of the decided (corroboration-worthy) statuses. */
export function isDecidedGrantStatus(status: string): boolean {
  return (DECIDED_GRANT_STATUSES as readonly string[]).includes(status);
}

/**
 * Build the recorder input for a decided grant application.
 *
 * Predicted (draft-time expectation): an award, the match score, the requested
 * amount. Actual (realized): the decision status, the awarded amount, the
 * decision date. Verification level L2; source `cross_source` with a
 * `source_ref` pointing at the application row. Emits exactly one governance
 * gate (`work_item_id` when a work item exists, else `grant_application_id`).
 */
export function buildGrantCorroborationInput(ev: GrantDecisionEvent): RecordOutcomeInput {
  return {
    nonprofit_id: ev.nonprofitId,
    ...(ev.workItemId
      ? { work_item_id: ev.workItemId }
      : { grant_application_id: ev.applicationId }),
    run_id: ev.runId ?? null,
    action_kind: 'grant_outcome',
    predicted: {
      expected_decision: 'awarded',
      match_score: ev.matchScore ?? null,
      amount_requested: ev.amountRequested ?? null,
    },
    actual: {
      decision: ev.status,
      amount_awarded: ev.amountAwarded ?? null,
      decision_date: ev.decisionDate ?? null,
    },
    verification_level: 'L2',
    source_attribution: buildAttribution({
      source: 'cross_source',
      source_ref: `nonprofit_grant_applications/${ev.applicationId}`,
      ingested_at: ev.occurredAt,
    }),
    measurement_period: null,
    recorded_by: 'outbox-dispatcher',
  };
}
