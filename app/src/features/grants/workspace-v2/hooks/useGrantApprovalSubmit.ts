import { useCallback, useState } from 'react';
import { intelligenceApi, type ApprovalEventInsert } from '@api';
import type { SignOffSubmission } from '../grant/review/SignOffControl';
import { isGrantApprovalPhilEnabled } from '../grant/review/grantApprovalPhilFlag';
import { buildGrantApprovalPayload } from '../grant/review/grantApprovalDraftAction';

/**
 * Flag-branch routing hook for one Review-and-Approval sign-off (Grants Wave E3).
 *
 * Given the application / nonprofit ids, the signing actor id, and the E1
 * `recordEvent`, it exposes one `submit(submission)` that branches on the client
 * flag `VITE_GRANTS_APPROVAL_PHIL`:
 *   - OFF (default): calls the injected `recordEvent` with the BYTE-FOR-BYTE E1 row
 *     (same snake_case keys, same `note.length > 0 ? note : null`, same
 *     `actor_id`). No draftAction is built and the Phil transport is never touched.
 *   - ON: builds the LAM-typed `grant_approval` payload (via the draftAction
 *     builder) and calls the phil transport (`intelligenceApi.commitGrantApproval`).
 *     A transport error is surfaced to the reviewer via `error`; there is NO silent
 *     fallback to the E1 direct insert (no double-write). The actor is sourced from
 *     the JWT on the Edge, so no `actorId` crosses the wire.
 *
 * Data access is ONLY via `@api`; this feature file never imports
 * `@lib/supabaseClient`. No `any`, no em dashes.
 */

export interface UseGrantApprovalSubmitArgs {
  applicationId: string;
  nonprofitId: string;
  /** The signing profile id (the E1 `actor_id`). */
  actorId: string;
  /** The unchanged E1 append: user-session RLS insert through `useGrantApprovals`. */
  recordEvent: (row: ApprovalEventInsert) => Promise<void>;
}

export interface UseGrantApprovalSubmit {
  /**
   * Route one sign-off through the E1 path (flag off) or phil (flag on). Resolves
   * `true` when the row was committed (E1 append or a clean phil commit) and `false`
   * when the ON path surfaced a transport error. Callers use this to clear a pending
   * approve-strip only on success.
   */
  submit: (submission: SignOffSubmission) => Promise<boolean>;
  /** True while a phil sign-off is in flight (the OFF path uses the hook's own `saving`). */
  busy: boolean;
  /** A surfaced error from the ON path, or null. Never triggers an E1 fallback. */
  error: string | null;
}

/** Build the exact E1 insert row (byte-for-byte with `ReviewApprovalPanel`'s onSubmit). */
function buildE1Row(
  submission: SignOffSubmission,
  args: Pick<UseGrantApprovalSubmitArgs, 'applicationId' | 'nonprofitId' | 'actorId'>,
): ApprovalEventInsert {
  return {
    application_id: args.applicationId,
    nonprofit_id: args.nonprofitId,
    reviewer_role: submission.reviewerRole,
    decision: submission.decision,
    note: submission.note.length > 0 ? submission.note : null,
    actor_id: args.actorId,
  };
}

export function useGrantApprovalSubmit(args: UseGrantApprovalSubmitArgs): UseGrantApprovalSubmit {
  const { applicationId, nonprofitId, actorId, recordEvent } = args;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(
    async (submission: SignOffSubmission): Promise<boolean> => {
      if (!isGrantApprovalPhilEnabled()) {
        // Flag OFF: the unchanged E1 path. Identical row, identical call.
        await recordEvent(buildE1Row(submission, { applicationId, nonprofitId, actorId }));
        return true;
      }

      // Flag ON: route through phil. Surface any error; never fall back to E1.
      setError(null);
      setBusy(true);
      try {
        const payload = buildGrantApprovalPayload(submission, { applicationId, nonprofitId });
        const { error: transportError } = await intelligenceApi.commitGrantApproval(payload);
        if (transportError) {
          setError(transportError.message || 'The sign-off could not be recorded. Please retry.');
          return false;
        }
        return true;
      } catch (caught: unknown) {
        const message =
          caught instanceof Error
            ? caught.message
            : 'The sign-off could not be recorded. Please retry.';
        setError(message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [applicationId, nonprofitId, actorId, recordEvent],
  );

  return { submit, busy, error };
}
