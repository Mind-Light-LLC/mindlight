import type {
  GrantApprovalActionPayload,
  GrantApprovalDecision,
  GrantApprovalReviewerRole,
} from './taskActionTypes';

/**
 * Pure validator for the single-source `grant_approval` draftAction payload
 * (`unknown` -> typed payload or errors). Mirrors the tolerant-reader discipline in
 * `src/api/domains/grantApprovals.types.ts` and the `validateTaskAction.ts` style:
 * no I/O, no throw, no `any`, no em dashes. The Edge action hand-mirrors these same
 * rules in `supabase/functions/phil/lib/grantApprovalAction.ts`; a mismatch is a
 * bug.
 *
 * Enforces: `applicationId` and `nonprofitId` are non-empty trimmed strings;
 * `reviewerRole` is in the four-value set; `decision` is in the three-value set;
 * `note` is an optional string (omitted / empty maps to no note). There is NO
 * `actorId`: the actor is always the JWT user on the Edge, never a payload field.
 */

export type ValidateGrantApprovalPayloadResult =
  { ok: true; payload: GrantApprovalActionPayload } | { ok: false; errors: string[] };

const REVIEWER_ROLE_VALUES: ReadonlySet<string> = new Set<GrantApprovalReviewerRole>([
  'grants_lead',
  'program',
  'finance',
  'executive',
]);

const DECISION_VALUES: ReadonlySet<string> = new Set<GrantApprovalDecision>([
  'approved',
  'changes_requested',
  'rejected',
]);

/** Read a trimmed string field, or '' when absent / non-string. */
function readTrimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function validateGrantApprovalPayload(raw: unknown): ValidateGrantApprovalPayloadResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['grant_approval payload must be a non-array object'] };
  }

  const o = raw as Record<string, unknown>;
  const errors: string[] = [];

  const applicationId = readTrimmed(o.applicationId);
  if (!applicationId) errors.push('applicationId is required');

  const nonprofitId = readTrimmed(o.nonprofitId);
  if (!nonprofitId) errors.push('nonprofitId is required');

  const reviewerRoleRaw = readTrimmed(o.reviewerRole);
  if (!REVIEWER_ROLE_VALUES.has(reviewerRoleRaw)) {
    errors.push('reviewerRole is invalid');
  }

  const decisionRaw = readTrimmed(o.decision);
  if (!DECISION_VALUES.has(decisionRaw)) {
    errors.push('decision is invalid');
  }

  let note: string | undefined;
  if (o.note == null) {
    note = undefined;
  } else if (typeof o.note === 'string') {
    const trimmed = o.note.trim();
    note = trimmed.length > 0 ? trimmed : undefined;
  } else {
    errors.push('note must be a string when present');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const payload: GrantApprovalActionPayload = {
    applicationId,
    nonprofitId,
    reviewerRole: reviewerRoleRaw as GrantApprovalReviewerRole,
    decision: decisionRaw as GrantApprovalDecision,
    ...(note === undefined ? {} : { note }),
  };

  return { ok: true, payload };
}
