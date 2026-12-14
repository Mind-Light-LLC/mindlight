import type { GrantApprovalActionPayload, GrantApprovalDraftAction } from '@/features/phil';
import type { SignOffSubmission } from './SignOffControl';

/**
 * Pure builder: a Review-and-Approval `SignOffSubmission` plus the application /
 * nonprofit ids -> the LAM-typed `grant_approval` payload -> the draftAction
 * `{ kind: 'grant_approval', payload }`. No I/O.
 *
 * The payload TYPE is imported from the Phil feature barrel (`@/features/phil`),
 * never a deep LAM path. The note is trimmed and an empty note is OMITTED (which the
 * Edge maps to a null column), matching the E1 rule `note.length > 0 ? note : null`
 * so the Phil path writes an identical row. There is NO `actorId`: the actor is
 * always the JWT user on the Edge, never a client-set field. No `any`, no em dashes.
 */

/** Build the LAM-typed payload from a sign-off submission and the two ids. */
export function buildGrantApprovalPayload(
  submission: SignOffSubmission,
  ids: { applicationId: string; nonprofitId: string },
): GrantApprovalActionPayload {
  const note = submission.note.trim();
  return {
    applicationId: ids.applicationId.trim(),
    nonprofitId: ids.nonprofitId.trim(),
    reviewerRole: submission.reviewerRole,
    decision: submission.decision,
    ...(note.length > 0 ? { note } : {}),
  };
}

/** Wrap the payload as the `{ kind: 'grant_approval', payload }` draftAction. */
export function buildGrantApprovalDraftAction(
  submission: SignOffSubmission,
  ids: { applicationId: string; nonprofitId: string },
): GrantApprovalDraftAction {
  return {
    kind: 'grant_approval',
    payload: buildGrantApprovalPayload(submission, ids),
  };
}
