import api from '@api/client';
import type { ApiResponse } from '../apiClientTypes';

/**
 * The coordination proof ledger, as the organization reads it
 * (docs/product/COORDINATION_LOOP.md). Both tables are written only by the
 * recorder triggers; the browser holds SELECT under org-scoped RLS and nothing
 * else, so this domain is reads and one RPC: the receipt, assembled server-side
 * and checked there against the caller's membership.
 */

export type CoordinationLoopKind =
  | 'volunteer_enquiry'
  | 'donor_csv_loaded'
  | 'grant_award_recorded'
  | 'grant_application_submitted'
  | 'phil_obligation_cited'
  | 'org_record_exported';

export type CoordinationLoopStatus = 'open' | 'completed' | 'declined';
export type CoordinationLoopOutcome = 'confirmed' | 'declined' | 'failed' | null;

export interface CoordinationLoopRow {
  id: string;
  nonprofit_id: string;
  kind: CoordinationLoopKind;
  proposal_table: string;
  proposal_id: string;
  status: CoordinationLoopStatus;
  outcome: CoordinationLoopOutcome;
  bypassed: boolean;
  platform_staff_acted: boolean;
  opened_clock: number | null;
  completed_clock: number | null;
  opened_at: string;
  completed_at: string | null;
}

export interface CoordinationReceiptStep {
  seq: number;
  step: string;
  object: { table: string; id: string };
  principal_kind: 'org_member' | 'external_actor' | 'system' | 'operator';
  actor_id: string | null;
  actor_is_platform_staff: boolean;
  request_role: string | null;
  door: string | null;
  trail_event_id: string | null;
  clock: number | null;
  recorded_at: string;
  detail: Record<string, unknown>;
}

/** The portable receipt, receipt_version 1. */
export interface CoordinationReceipt {
  receipt_version: number;
  generated_at: string;
  loop: {
    id: string;
    kind: CoordinationLoopKind;
    status: CoordinationLoopStatus;
    outcome: CoordinationLoopOutcome;
    bypassed: boolean;
    platform_staff_acted: boolean;
    opened_at: string;
    opened_clock: number | null;
    completed_at: string | null;
    completed_clock: number | null;
  };
  organization: { id: string; name: string; ein: string | null } | null;
  principal: {
    proposer: { name: string; proposed_at: string } | null;
    decided_by: { id: string; name: string | null; decided_at: string | null } | null;
    approved_by: { id: string; name: string | null; approved_at: string | null } | null;
  };
  evidence: CoordinationReceiptStep[];
  action: {
    message_id: string;
    subject: string;
    status: string;
    sent_at: string | null;
    provider_message_id: string | null;
  } | null;
  outcome: { status: string; updated_at: string } | null;
  completeness: {
    steps_present: string[];
    steps_missing: string[];
    complete: boolean;
    counts_toward_gate: boolean;
  };
}

/** The columns the row type reads, named so a renamed one fails at query time. */
const LOOP_COLUMNS =
  'id, nonprofit_id, kind, proposal_table, proposal_id, status, outcome, bypassed, platform_staff_acted, opened_clock, completed_clock, opened_at, completed_at';

export const coordinationLoopsApi = {
  /** The organization's loops, newest first, bounded. A plain RLS read. */
  list: (nonprofitId: string, limit = 200) =>
    api.query('coordination_loops', (q) =>
      q
        .select(LOOP_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .order('opened_at', { ascending: false })
        .limit(limit),
    ) as Promise<ApiResponse<CoordinationLoopRow[]>>,

  /** The loop that a proposal opened, if any. */
  forProposal: (nonprofitId: string, proposalId: string) =>
    api.query('coordination_loops', (q) =>
      q
        .select(LOOP_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .eq('proposal_id', proposalId)
        .maybeSingle(),
    ) as Promise<ApiResponse<CoordinationLoopRow | null>>,

  /** The receipt. Membership is checked inside the function. */
  receipt: (loopId: string): Promise<ApiResponse<CoordinationReceipt>> =>
    api.rpc('coordination_loop_receipt', { p_loop_id: loopId }) as Promise<
      ApiResponse<CoordinationReceipt>
    >,
};
