/**
 * Phil flag_draft DB port interface (Edge / Deno runtime).
 *
 * The injectable seam for the `commits_on_approve` write (mirrors
 * expenseCategorize.port.ts). Tests inject a fake; the approve action injects
 * `createFlagDraftPort(serviceRoleClient, actorUserId)`. ONE responsibility:
 * insert one `public.bug_reports` row on exactly the reporter columns, stamped
 * with the approving person's id (held by the port, never in the payload), and
 * return the row id for the receipt. No cross-runtime import. No `any`.
 */

import type { FlagDraftWritePayload } from './flagDraft.io.ts';

export type { FlagDraftWritePayload };

/** What the insert returned. */
export interface FlagDraftWriteResult {
  /** The `bug_reports.id` the row was born with; the receipt names it. */
  reportId: string;
  /** The `audit_logs` row id, or null when the audit write was refused (fail-soft). */
  auditId: string | null;
}

/** The injectable port. The skill depends only on this interface. */
export interface FlagDraftPort {
  /**
   * INSERT one `bug_reports` row as the approving person: `nonprofit_id`,
   * `reporter_id` (the actor the port was built with), `severity`, `line`,
   * `evidence`, `credit_opt_in`, and nothing else. Refuses without an actor.
   * Returns the new row id. Called ONLY from `commit()`, after approval.
   */
  insertBugReport(payload: FlagDraftWritePayload): Promise<FlagDraftWriteResult>;
}

/**
 * Typed port failure. A FIXED, non-sensitive message only; never the raw DB
 * error, SQL, or a secret. `identity`: no approving person was threaded in;
 * `write`: the insert was refused. `commit()` propagates it, so the action
 * fails cleanly without a phantom receipt.
 */
export class FlagDraftPortError extends Error {
  constructor(stage: 'identity' | 'write') {
    super(`flag_draft ${stage} failed`);
    this.name = 'FlagDraftPortError';
  }
}
