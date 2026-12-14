/**
 * Phil grant_submit skill typed io + pure helpers (Edge / Deno runtime).
 *
 * The `commits_on_approve` submit's type surface and side-effect-free helpers. Per
 * the distillation `<skill>.io.ts` pattern this module is pure: no I/O, no provider,
 * no DB, no `any`. It declares:
 *   - the submit input `GrantSubmitInput`,
 *   - the loaded `GrantSubmitRow` (the gate columns: `status`, `approved_by_user`,
 *     `approved_at`, `submitted_date`, `phil_drafted_at`),
 *   - the `GrantSubmitWritePayload` (the EXACT columns the submit UPDATE touches:
 *     `status = 'submitted'` + `submitted_date`, and NOTHING else, a TYPE invariant),
 *   - the `GrantSubmitPort` interface,
 *   - the `SubmitGateDecision` discriminated result, and
 *   - the pure `evaluateSubmitGate(row)` decision function.
 *
 * The write payload omits `approved_by_user` / `approved_at` (those are NEVER
 * written by submit) and omits `question_answers` / `cited_evidence` (submit does
 * not author content) BY CONSTRUCTION, so the port can never stamp approval or
 * re-author a draft from the submit path. That invariant is a TYPE invariant here,
 * not just a runtime check.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { GrantComplianceBlocker } from './grantComplianceReview.ts';
import { DECIDED_STATUSES } from './grantReview.io.ts';

/** The terminal status submit moves an approved draft to. */
export const SUBMITTED_STATUS = 'submitted' as const;

// ─── Input ───────────────────────────────────────────────────────────────────

/** The skill input: a single grant-application row, addressed by its id. */
export interface GrantSubmitInput {
  applicationId: string;
}

// ─── Loaded row (the gate columns only) ────────────────────────────────────────

/**
 * The gate columns the submit reads. Approval is represented by BOTH
 * `approvedByUser` and `approvedAt` being non-null (the human gate stamped them);
 * `status` + `submittedDate` express whether the row is already submitted.
 * `philDraftedAt` is informational (a human-authored row is not a Phil submit
 * target, but the gate keys on the approval columns + status, not authorship).
 */
export interface GrantSubmitRow {
  applicationId: string;
  status: string;
  approvedByUser: string | null;
  approvedAt: string | null;
  submittedDate: string | null;
  philDraftedAt: string | null;
  complianceBlockers?: readonly GrantComplianceBlocker[];
}

// ─── Write payload (the EXACT columns the UPDATE touches) ──────────────────────

/**
 * The submit write payload. The port UPDATEs ONLY `status` + `submitted_date` on
 * the identified row. `approved_by_user` / `approved_at` are absent by construction
 * (submit never stamps approval) and `question_answers` / `cited_evidence` are
 * absent (submit never authors content). This is a TYPE invariant.
 */
export interface GrantSubmitWritePayload {
  applicationId: string;
  nonprofitId: string;
  status: typeof SUBMITTED_STATUS;
  /** new Date().toISOString() at submit time. */
  submittedDate: string;
}

/** The port's submit result: whether the gated UPDATE matched a row + the audit row id. */
export interface GrantSubmitWriteResult {
  /** True when the gated UPDATE actually transitioned a row to submitted. */
  submitted: boolean;
  applicationId: string | null;
  auditId: string | null;
}

// ─── The injectable port ───────────────────────────────────────────────────────

/**
 * The injectable DB seam. The skill depends only on this interface; tests inject
 * a fake (no live DB), and the entrypoint injects the real service-role port.
 */
export interface GrantSubmitPort {
  /** Read the gate columns for this org + application. Null when absent. */
  loadApplication(nonprofitId: string, applicationId: string): Promise<GrantSubmitRow | null>;
  /**
   * Run the single gated UPDATE (`status='submitted', submitted_date=now()`) with
   * the approval gate re-asserted in SQL, then write EXACTLY ONE audit row on a
   * successful transition. Audit-after-successful-write.
   */
  submit(payload: GrantSubmitWritePayload): Promise<GrantSubmitWriteResult>;
}

// ─── The submit gate (pure) ────────────────────────────────────────────────────

/**
 * The submit gate decision. `approved` is the ONLY decision that authorizes a
 * write; every other decision is a refuse (no write).
 */
export type SubmitGateDecision =
  | { kind: 'approved' }
  | { kind: 'not_approved' }
  | { kind: 'already_submitted' }
  | { kind: 'compliance_blocked'; blockers: readonly GrantComplianceBlocker[] }
  | { kind: 'missing' };

export type SubmitGateVerdict = SubmitGateDecision;

/** True when both approval columns are stamped (the human gate cleared the draft). */
export function isApproved(row: GrantSubmitRow): boolean {
  return (
    typeof row.approvedByUser === 'string' &&
    row.approvedByUser.trim().length > 0 &&
    typeof row.approvedAt === 'string' &&
    row.approvedAt.trim().length > 0
  );
}

/**
 * The pure submit gate. Order is load-bearing:
 *   1. a missing row is `missing`,
 *   2. an already-submitted / decided row is `already_submitted` (checked BEFORE
 *      approval so a decided-but-unapproved historical row is not mis-reported),
 *   3. a row missing either approval column is `not_approved`,
 *   4. otherwise `approved`.
 */
export function evaluateSubmitGate(row: GrantSubmitRow | null): SubmitGateDecision {
  if (!row) return { kind: 'missing' };
  if (isDecided(row)) return { kind: 'already_submitted' };
  if (!isApproved(row)) return { kind: 'not_approved' };
  if ((row.complianceBlockers?.length ?? 0) > 0) {
    return { kind: 'compliance_blocked', blockers: row.complianceBlockers! };
  }
  return { kind: 'approved' };
}

/** A row is decided when its status is submitted/terminal OR it already has a submitted_date. */
export function isDecided(row: GrantSubmitRow): boolean {
  if (DECIDED_STATUSES.includes(row.status.trim().toLowerCase())) return true;
  return typeof row.submittedDate === 'string' && row.submittedDate.trim().length > 0;
}

// ─── User-visible copy (bounded, em-dash-free, no domain) ──────────────────────

/** The submit refuse / success copy per gate decision. Names no domain, URL, or email. */
export function renderSubmitText(decision: SubmitGateDecision): string {
  switch (decision.kind) {
    case 'approved':
      return 'This application is approved. I marked it submitted.';
    case 'not_approved':
      return 'I cannot submit this application yet because it has not been approved. Approve the draft first, then submit.';
    case 'already_submitted':
      return 'This application is already submitted, so there is nothing to do.';
    case 'compliance_blocked': {
      const summary = decision.blockers.map((b) => b.detail).join(' ');
      return `I cannot submit this application because compliance checks failed (${decision.blockers.length} blocker(s)): ${summary}`.slice(
        0,
        480,
      );
    }
    case 'missing':
      return 'I could not find that grant application to submit.';
  }
}

/** The reason string the loop surfaces on an abstain (the non-approved gate cases). */
export function submitAbstainReason(decision: SubmitGateDecision): string | null {
  if (decision.kind === 'approved') return null;
  return renderSubmitText(decision);
}
