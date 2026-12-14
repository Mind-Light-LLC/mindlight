/**
 * Foundation Live Bilateral GMS API (Wave 3 Cell B3.3).
 * Typed queries and mutations over the 7 Foundation GMS tables in
 * `20261207120300_foundation_gms_bilateral_tables.sql`, plus pure calculators.
 * Zero `any`, zero em dashes.
 */
import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import { asClearinghouseError, type ClearinghouseDbClient } from './types';
import {
  createFoundationAdvisedFund,
  createFoundationGrantAward,
  createFoundationGrantTranche,
  listFoundationAdvisedFunds,
  listFoundationGrantAwards,
  listFoundationGrantTranches,
  releaseFoundationGrantTranche,
  updateFoundationGrantAward,
} from './foundationGmsAwardApi';
import {
  appendBilateralClarificationMessage,
  createBilateralClarificationThread,
  createFoundationSiteVisit,
  listBilateralClarificationThreads,
  listFoundationSiteVisits,
  updateFoundationSiteVisit,
} from './foundationGmsBilateralApi';
import {
  buildForm990PfPartXivSchedule,
  calculateQualifyingPayoutPace,
  evaluateBudgetLineVarianceGuard,
  formatRestrictionPurposeLabel,
} from './foundationGmsCalculators';
import type {
  CreateFoundationRfpSubmissionInput,
  FoundationApplicationReview,
  FoundationRfpSubmission,
  UpdateFoundationRfpSubmissionInput,
  UpsertFoundationApplicationReviewInput,
} from './foundationGmsTypes';

export * from './foundationGmsTypes';
export {
  appendBilateralClarificationMessage,
  buildForm990PfPartXivSchedule,
  calculateQualifyingPayoutPace,
  createBilateralClarificationThread,
  createFoundationAdvisedFund,
  createFoundationGrantAward,
  createFoundationGrantTranche,
  createFoundationSiteVisit,
  evaluateBudgetLineVarianceGuard,
  formatRestrictionPurposeLabel,
  listBilateralClarificationThreads,
  listFoundationAdvisedFunds,
  listFoundationGrantAwards,
  listFoundationGrantTranches,
  listFoundationSiteVisits,
  releaseFoundationGrantTranche,
  updateFoundationGrantAward,
  updateFoundationSiteVisit,
};

const SUBMISSION_COLS =
  'id, rfp_id, foundation_principal_id, nonprofit_id, tenant_id, submission_title, program_area, requested_amount_cents, status, submitted_by, submitted_at, decision_at, decision_notes, narrative_payload, budget_payload, data_room_snapshot_id, source_system, source_record_id, created_at, updated_at, deleted_at';
const REVIEW_COLS =
  'id, submission_id, foundation_principal_id, nonprofit_id, tenant_id, reviewer_user_id, review_stage, recommendation, overall_score, rubric_scores, conflict_of_interest_disclosed, internal_notes, completed_at, source_system, source_record_id, created_at, updated_at, deleted_at';

const db = (): ClearinghouseDbClient => api.supabase as unknown as ClearinghouseDbClient;
const fail = <T>(message: string): ApiResponse<T> => ({ data: null, error: new Error(message) });
const isNonNegInt = (v: number): boolean => Number.isInteger(v) && v >= 0;

async function getCurrentUserId(): Promise<string | null> {
  const authRes = await db().auth.getUser();
  return authRes.data.user?.id ?? null;
}

function wrapList<T>(res: {
  data: T[] | null;
  error: { message: string } | null;
}): ApiResponse<T[]> {
  return res.error
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data ?? [], error: null };
}

function wrapSingle<T>(res: { data: T | null; error: { message: string } | null }): ApiResponse<T> {
  return res.error || !res.data
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data, error: null };
}

export async function listFoundationRfpSubmissions(
  foundationPrincipalId: string,
): Promise<ApiResponse<FoundationRfpSubmission[]>> {
  const id = foundationPrincipalId.trim();
  if (!id) return fail('foundationPrincipalId is required.');
  const res = await db()
    .from<FoundationRfpSubmission>('foundation_rfp_submissions')
    .select(SUBMISSION_COLS)
    .eq('foundation_principal_id', id)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(200);
  return wrapList(res);
}

export async function createFoundationRfpSubmission(
  input: CreateFoundationRfpSubmissionInput,
): Promise<ApiResponse<FoundationRfpSubmission>> {
  const foundationId = input.foundationPrincipalId.trim();
  const nonprofitId = input.nonprofitId.trim();
  const title = input.submissionTitle.trim();
  const requested = input.requestedAmountCents ?? 0;
  if (!foundationId || !nonprofitId) {
    return fail('foundationPrincipalId and nonprofitId are required.');
  }
  if (!title) return fail('submissionTitle is required.');
  if (!isNonNegInt(requested)) return fail('requestedAmountCents must be a non-negative integer.');
  const status = input.status ?? 'draft';
  const userId = await getCurrentUserId();
  const res = await db()
    .from<FoundationRfpSubmission>('foundation_rfp_submissions')
    .insert({
      rfp_id: input.rfpId ?? null,
      foundation_principal_id: foundationId,
      nonprofit_id: nonprofitId,
      submission_title: title,
      program_area: input.programArea?.trim() || null,
      requested_amount_cents: requested,
      status,
      submitted_by: status === 'submitted' ? userId : null,
      submitted_at: status === 'submitted' ? new Date().toISOString() : null,
      narrative_payload: input.narrativePayload ?? {},
      budget_payload: input.budgetPayload ?? {},
      data_room_snapshot_id: input.dataRoomSnapshotId ?? null,
    })
    .select(SUBMISSION_COLS)
    .single();
  return wrapSingle(res);
}

export async function updateFoundationRfpSubmission(
  submissionId: string,
  patch: UpdateFoundationRfpSubmissionInput,
): Promise<ApiResponse<FoundationRfpSubmission>> {
  const id = submissionId.trim();
  if (!id) return fail('submissionId is required.');
  if (patch.requestedAmountCents !== undefined && !isNonNegInt(patch.requestedAmountCents)) {
    return fail('requestedAmountCents must be a non-negative integer.');
  }
  const dbPatch: Record<string, unknown> = {};
  if (patch.status !== undefined) dbPatch.status = patch.status;
  if (patch.decisionNotes !== undefined) dbPatch.decision_notes = patch.decisionNotes;
  if (patch.decisionAt !== undefined) dbPatch.decision_at = patch.decisionAt;
  if (patch.requestedAmountCents !== undefined) {
    dbPatch.requested_amount_cents = patch.requestedAmountCents;
  }
  if (patch.narrativePayload !== undefined) dbPatch.narrative_payload = patch.narrativePayload;
  if (patch.budgetPayload !== undefined) dbPatch.budget_payload = patch.budgetPayload;
  const res = await db()
    .from<FoundationRfpSubmission>('foundation_rfp_submissions')
    .update(dbPatch)
    .eq('id', id)
    .is('deleted_at', null)
    .select(SUBMISSION_COLS)
    .single();
  return wrapSingle(res);
}

export async function listFoundationApplicationReviews(
  foundationPrincipalId: string,
  submissionId?: string,
): Promise<ApiResponse<FoundationApplicationReview[]>> {
  const id = foundationPrincipalId.trim();
  if (!id) return fail('foundationPrincipalId is required.');
  let q = db()
    .from<FoundationApplicationReview>('foundation_application_reviews')
    .select(REVIEW_COLS)
    .eq('foundation_principal_id', id)
    .is('deleted_at', null);
  if (submissionId?.trim()) q = q.eq('submission_id', submissionId.trim());
  return wrapList(await q.order('updated_at', { ascending: false }).limit(200));
}

export async function upsertFoundationApplicationReview(
  input: UpsertFoundationApplicationReviewInput,
): Promise<ApiResponse<FoundationApplicationReview>> {
  const submissionId = input.submissionId.trim();
  const foundationId = input.foundationPrincipalId.trim();
  const nonprofitId = input.nonprofitId.trim();
  if (!submissionId || !foundationId || !nonprofitId) {
    return fail('submissionId, foundationPrincipalId, and nonprofitId are required.');
  }
  if (
    input.overallScore !== undefined &&
    input.overallScore !== null &&
    (input.overallScore < 0 || input.overallScore > 100)
  ) {
    return fail('overallScore must be between 0 and 100.');
  }
  const reviewerId = await getCurrentUserId();
  if (!reviewerId) return fail('Authenticated reviewer session is required.');
  const res = await db()
    .from<FoundationApplicationReview>('foundation_application_reviews')
    .upsert(
      {
        submission_id: submissionId,
        foundation_principal_id: foundationId,
        nonprofit_id: nonprofitId,
        reviewer_user_id: reviewerId,
        review_stage: input.reviewStage ?? 'initial_screen',
        recommendation: input.recommendation ?? 'pending',
        overall_score: input.overallScore ?? null,
        rubric_scores: input.rubricScores ?? {},
        conflict_of_interest_disclosed: input.conflictOfInterestDisclosed ?? false,
        internal_notes: input.internalNotes ?? null,
        completed_at: input.completedAt ?? null,
      },
      { onConflict: 'submission_id,reviewer_user_id,review_stage' },
    )
    .select(REVIEW_COLS)
    .single();
  return wrapSingle(res);
}

export const foundationGmsApi = {
  listFoundationRfpSubmissions,
  createFoundationRfpSubmission,
  updateFoundationRfpSubmission,
  listFoundationApplicationReviews,
  upsertFoundationApplicationReview,
  listFoundationAdvisedFunds,
  createFoundationAdvisedFund,
  listFoundationGrantAwards,
  createFoundationGrantAward,
  updateFoundationGrantAward,
  listFoundationGrantTranches,
  createFoundationGrantTranche,
  releaseFoundationGrantTranche,
  listFoundationSiteVisits,
  createFoundationSiteVisit,
  updateFoundationSiteVisit,
  listBilateralClarificationThreads,
  createBilateralClarificationThread,
  appendBilateralClarificationMessage,
  calculateQualifyingPayoutPace,
  evaluateBudgetLineVarianceGuard,
  buildForm990PfPartXivSchedule,
  formatRestrictionPurposeLabel,
};
