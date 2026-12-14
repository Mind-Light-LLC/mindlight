/**
 * Phil grant_approval typed io (Edge / Deno runtime).
 *
 * The Review-and-Approval sign-off's pure type surface. This is DELIBERATELY NOT a
 * `Skill`: it has no `match` / `run`, so the registry can never route it and no model
 * output can trigger it (identical posture to `grantApprove.io.ts`). The only way a
 * `grant_approval_events` row is ever inserted on this path is through the
 * authenticated `grant_approval` Edge ACTION, which sources `actorId` from the JWT
 * actor and calls `GrantApprovalPort.recordEvent`.
 *
 * This module HAND-MIRRORS the LAM payload TYPE that is single-sourced in
 * `src/features/phil/lam/schema/taskActionTypes.ts` (`GrantApprovalActionPayload`).
 * A cross-runtime import is forbidden (`.claude/rules/supabase.md`), so the
 * duplication is intentional; the two must stay in sync (a mismatch is a bug). The
 * reviewer-role and decision unions equal the E1 `grant_approval_events` CHECK sets.
 *
 * Per the distillation `<skill>.io.ts` pattern this module is pure: no I/O, no
 * provider, no DB, no `any`, no em dashes.
 */

// ─── Payload (hand-mirror of the LAM single source) ────────────────────────────

/** Reviewer role; MUST equal the E1 `reviewer_role` CHECK set. */
export type GrantApprovalReviewerRole = 'grants_lead' | 'program' | 'finance' | 'executive';

/** Approval decision; MUST equal the E1 `decision` CHECK set. */
export type GrantApprovalDecision = 'approved' | 'changes_requested' | 'rejected';

/**
 * The `grant_approval` payload (Edge-local mirror of the LAM
 * `GrantApprovalActionPayload`). There is NO `actorId` field: the actor is ALWAYS
 * the JWT user the action passed in, never a body field or model output.
 */
export interface GrantApprovalPayload {
  applicationId: string;
  nonprofitId: string;
  reviewerRole: GrantApprovalReviewerRole;
  decision: GrantApprovalDecision;
  note?: string;
}

// ─── Port input ────────────────────────────────────────────────────────────────

/**
 * The record input. `actorId` is the AUTHENTICATED JWT actor id the entrypoint
 * resolved; it is NEVER read from a request-body free field or any model output. The
 * action constructs this with `actorId = user.id`.
 */
export interface GrantApprovalInput extends GrantApprovalPayload {
  /** The authenticated actor id from the JWT. NOT a model output, NOT a body field. */
  actorId: string;
}

// ─── Result ────────────────────────────────────────────────────────────────────

/**
 * The record result. `recorded` is true when the append-only insert wrote one row.
 * The events table is append-only with NO unique constraint, so this path is NOT
 * idempotent: a repeat identical call records a SECOND event (this is correct, not a
 * bug; the reducer derives current state from the latest row).
 */
export interface GrantApprovalResult {
  recorded: boolean;
  eventId: string | null;
  applicationId: string | null;
  auditId: string | null;
}

// ─── The injectable port ───────────────────────────────────────────────────────

/**
 * The injectable DB seam for the sign-off insert. The action depends only on this
 * interface; tests inject a fake (no live DB), and the entrypoint injects the real
 * service-role port. `recordEvent` inserts EXACTLY the E1 row shape into
 * `public.grant_approval_events` and, on a successful insert, writes EXACTLY ONE
 * audit row (audit-after-successful-write).
 */
export interface GrantApprovalPort {
  recordEvent(args: GrantApprovalInput): Promise<GrantApprovalResult>;
}

// ─── User-visible copy (bounded, em-dash-free, no domain) ──────────────────────

/** The record result copy. Names no domain, URL, or email. */
export function renderApprovalText(result: GrantApprovalResult): string {
  if (result.recorded) {
    return 'I recorded your sign-off on this application.';
  }
  return 'The sign-off was not recorded. Please retry.';
}
