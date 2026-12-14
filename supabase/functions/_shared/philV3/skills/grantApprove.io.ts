/**
 * Phil grant_approve gate typed io (Edge / Deno runtime).
 *
 * The human approval gate's pure type surface. This is DELIBERATELY NOT a `Skill`:
 * it has no `match` / `run`, so the registry can never route it and no model output
 * can trigger it. The only way the approval columns
 * (`approved_by_user` / `approved_at`) are ever written is through the authenticated
 * `grant_approve` Edge ACTION, which sources `approvedByUser` from the JWT actor and
 * calls `GrantApprovePort.stampApproval`.
 *
 * Per the distillation `<skill>.io.ts` pattern this module is pure: no I/O, no
 * provider, no DB, no `any`, no em dashes.
 */

// ─── Input ───────────────────────────────────────────────────────────────────

/**
 * The approve gate input. `approvedByUser` is the AUTHENTICATED JWT actor id the
 * entrypoint resolved; it is NEVER read from a request-body free field or any model
 * output. The action constructs this with `approvedByUser = user.id`.
 */
export interface GrantApproveInput {
  applicationId: string;
  nonprofitId: string;
  /** The authenticated actor id from the JWT. NOT a model output, NOT a body field. */
  approvedByUser: string;
}

// ─── Result ───────────────────────────────────────────────────────────────────

/**
 * The approve gate result. `approved` is true only when the gated UPDATE actually
 * stamped a pending row (`phil_drafted_at IS NOT NULL AND approved_at IS NULL`); a
 * re-approval or a non-pending / human-authored row is a no-op (`approved: false`,
 * no audit). `auditId` is present only on a real stamp.
 */
export interface GrantApproveResult {
  /** True when this call stamped a pending row; false for a no-op (re-approval, non-pending). */
  approved: boolean;
  applicationId: string | null;
  approvedByUser: string | null;
  approvedAt: string | null;
  auditId: string | null;
}

// ─── The injectable port ───────────────────────────────────────────────────────

/**
 * The injectable DB seam for the approval stamp. The action depends only on this
 * interface; tests inject a fake (no live DB), and the entrypoint injects the real
 * service-role port.
 *
 * `stampApproval` runs a single gated UPDATE
 * (`SET approved_by_user = <actor>, approved_at = now()
 *   WHERE id = :applicationId AND nonprofit_id = :nonprofitId
 *   AND phil_drafted_at IS NOT NULL AND approved_at IS NULL`),
 * then writes EXACTLY ONE audit row on a real stamp. Audit-after-successful-write.
 */
export interface GrantApprovePort {
  stampApproval(args: GrantApproveInput): Promise<GrantApproveResult>;
}

// ─── User-visible copy (bounded, em-dash-free, no domain) ──────────────────────

/** The approve result copy. Names no domain, URL, or email. */
export function renderApproveText(result: GrantApproveResult): string {
  if (result.approved) {
    return 'I recorded your approval. This application is now ready to submit.';
  }
  return 'There was nothing to approve. The application is either already approved or not a pending Phil draft.';
}
