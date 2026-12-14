/**
 * Canonical LAM TaskAction schema version, action kinds, risk classes, and step
 * contracts shared across the web application and Deno Edge functions.
 *
 * Zero external dependencies. No any.
 */

/** Bump when TaskActionV1 shape or validation rules change incompatibly. */
export const TASK_ACTION_SCHEMA_VERSION = 1 as const;

export type LamActionKind =
  'navigate' | 'open_modal' | 'assistant_action' | 'form_patch' | 'fetch_context';

export const LAM_ACTION_KINDS: readonly LamActionKind[] = [
  'navigate',
  'open_modal',
  'assistant_action',
  'form_patch',
  'fetch_context',
];

export function isLamActionKind(value: string): value is LamActionKind {
  return (LAM_ACTION_KINDS as readonly string[]).includes(value);
}

export type LamRiskClass = 'read_only' | 'draft' | 'commits_on_approve';

/**
 * Reviewer role for a grant approval sign-off. Matches ReviewerRole and the
 * grant_approval_events.reviewer_role CHECK constraint.
 */
export type GrantApprovalReviewerRole = 'grants_lead' | 'program' | 'finance' | 'executive';

/**
 * Approval decision for a grant approval sign-off. Matches ApprovalDecision and
 * the grant_approval_events.decision CHECK constraint.
 */
export type GrantApprovalDecision = 'approved' | 'changes_requested' | 'rejected';

/**
 * Single-source payload for the grant_approval draftAction. Kept separate from
 * LamActionKind on TaskActionV1: TaskActionV1 drives the LAM step runner while
 * this payload drives one governed Edge write. Actor identity is resolved from
 * the authenticated JWT on Edge and never supplied by the client.
 */
export interface GrantApprovalActionPayload {
  /** Required; trimmed; empty string rejected. */
  applicationId: string;
  /** Required; trimmed; empty string rejected. */
  nonprofitId: string;
  reviewerRole: GrantApprovalReviewerRole;
  decision: GrantApprovalDecision;
  /** Optional plain-language note; omitted when empty (maps to null on write). */
  note?: string;
}

/** The draftAction wrapper built by the client and unwrapped by the transport. */
export interface GrantApprovalDraftAction {
  kind: 'grant_approval';
  payload: GrantApprovalActionPayload;
}

/** Canonical LAM step for Mind Light (v1). */
export type TaskActionV1 = {
  taskActionVersion: typeof TASK_ACTION_SCHEMA_VERSION;
  stepIndex: number;
  intent: string;
  actionKind: LamActionKind;
  target: string;
  args: Record<string, unknown>;
  preconditions?: Record<string, unknown>;
  risk: LamRiskClass;
  /** Stable entity ids from the grounding pack (programId, grantId, etc.). */
  groundingRefs?: Record<string, string | null | undefined>;
};
