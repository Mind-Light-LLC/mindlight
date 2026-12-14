/**
 * Unified Off-Platform Grant Export & Bilateral Foundation GMS Snapshot Submission.
 * Freezes one immutable snapshot, links `nonprofit_grant_applications.latest_snapshot_id`,
 * and creates/updates `foundation_rfp_submissions.artifact_snapshot_id` for active or
 * unclaimed-shadow foundation principals.
 * Zero `any`, zero em dashes.
 */
import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import { asClearinghouseError, type ClearinghouseDbClient } from './types';
import { freezeBilateralArtifactSnapshot } from './bilateralSnapshotFreeze';
import type {
  SubmitUnifiedGrantSnapshotInput,
  UnifiedFoundationRfpSubmissionRow,
  UnifiedGrantApplicationRow,
  UnifiedGrantSnapshotSubmissionResult,
} from './bilateralSnapshotTypes';

const GRANT_APP_COLS =
  'id, nonprofit_id, grant_opportunity_id, status, title, funder_name, funder_principal_id, latest_snapshot_id, approved_by_user, approved_at, submitted_date, updated_at';
const UNIFIED_SUBMISSION_COLS =
  'id, rfp_id, foundation_principal_id, nonprofit_id, tenant_id, submission_title, program_area, requested_amount_cents, status, submitted_by, submitted_at, narrative_payload, budget_payload, data_room_snapshot_id, artifact_snapshot_id, source_system, source_record_id, created_at, updated_at, deleted_at';
const PRINCIPAL_LOOKUP_COLS = 'id, principal_kind, display_name, metadata, deleted_at';

interface PrincipalLookupRow {
  id: string;
  principal_kind: string;
  display_name: string;
  metadata: Record<string, unknown>;
  deleted_at: string | null;
}

const db = (): ClearinghouseDbClient => api.supabase as unknown as ClearinghouseDbClient;
const fail = <T>(message: string): ApiResponse<T> => ({ data: null, error: new Error(message) });

export async function submitUnifiedGrantSnapshot(
  input: SubmitUnifiedGrantSnapshotInput,
): Promise<ApiResponse<UnifiedGrantSnapshotSubmissionResult>> {
  const nonprofitId = input.nonprofitId.trim();
  const grantAppId = input.grantApplicationId.trim();
  const title = input.title.trim();
  const counterpartyId = input.counterpartyPrincipalId?.trim() || null;
  const requestedCents = input.requestedAmountCents ?? 0;
  if (!nonprofitId || !grantAppId) {
    return fail('nonprofitId and grantApplicationId are required.');
  }
  if (!Number.isInteger(requestedCents) || requestedCents < 0) {
    return fail('requestedAmountCents must be a non-negative integer.');
  }

  let isFoundationCounterparty = false;
  if (counterpartyId) {
    const principalRes = await db()
      .from<PrincipalLookupRow>('stakeholder_principals')
      .select(PRINCIPAL_LOOKUP_COLS)
      .eq('id', counterpartyId)
      .is('deleted_at', null)
      .maybeSingle();
    if (principalRes.error) return { data: null, error: asClearinghouseError(principalRes.error) };
    if (!principalRes.data) return fail('Counterparty principal not found or inaccessible.');
    isFoundationCounterparty = principalRes.data.principal_kind === 'foundation';
  }

  const frozenRes = await freezeBilateralArtifactSnapshot({
    issuerNonprofitId: nonprofitId,
    counterpartyPrincipalId: counterpartyId,
    artifactKind: input.artifactKind ?? 'full_grant_proposal',
    title,
    versionNumber: input.versionNumber,
    canonicalDocumentAst: input.canonicalDocumentAst,
    structuredSchedules: input.structuredSchedules,
    attachmentManifest: input.attachmentManifest,
    shareImmediately: Boolean(counterpartyId),
    sourceRecordId: grantAppId,
  });
  if (frozenRes.error || !frozenRes.data) {
    return { data: null, error: frozenRes.error ?? new Error('Failed to freeze grant snapshot.') };
  }
  const snapshot = frozenRes.data;
  const nowIso = snapshot.approved_at ?? new Date().toISOString();

  const appPatch: Record<string, unknown> = {
    latest_snapshot_id: snapshot.id,
    approved_by_user: snapshot.approved_by,
    approved_at: nowIso,
  };
  if (counterpartyId) appPatch.funder_principal_id = counterpartyId;
  if (input.markApplicationSubmitted ?? true) {
    appPatch.status = 'submitted';
    appPatch.submitted_date = nowIso;
  }

  const appRes = await db()
    .from<UnifiedGrantApplicationRow>('nonprofit_grant_applications')
    .update(appPatch)
    .eq('id', grantAppId)
    .eq('nonprofit_id', nonprofitId)
    .select(GRANT_APP_COLS)
    .single();
  if (appRes.error || !appRes.data) {
    return {
      data: null,
      error: asClearinghouseError(appRes.error, 'Failed to link nonprofit grant application.'),
    };
  }

  if (!counterpartyId || !isFoundationCounterparty) {
    return {
      data: {
        snapshot,
        grantApplication: appRes.data,
        foundationSubmission: null,
        deliveryMode: 'off_platform_export_only',
      },
      error: null,
    };
  }

  let targetSubId = input.existingSubmissionId?.trim() || null;
  if (!targetSubId) {
    let lookup = db()
      .from<UnifiedFoundationRfpSubmissionRow>('foundation_rfp_submissions')
      .select(UNIFIED_SUBMISSION_COLS)
      .eq('foundation_principal_id', counterpartyId)
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null);
    lookup = input.rfpId?.trim()
      ? lookup.eq('rfp_id', input.rfpId.trim())
      : lookup.eq('source_record_id', grantAppId);
    const existingSub = await lookup.maybeSingle();
    if (existingSub.error) return { data: null, error: asClearinghouseError(existingSub.error) };
    targetSubId = existingSub.data?.id ?? null;
  }

  const subPayload: Record<string, unknown> = {
    submission_title: snapshot.title,
    program_area: input.programArea?.trim() || null,
    requested_amount_cents: requestedCents,
    status: 'submitted',
    submitted_by: snapshot.approved_by,
    submitted_at: nowIso,
    narrative_payload: snapshot.canonical_document_ast,
    budget_payload: snapshot.structured_schedules,
    data_room_snapshot_id: input.dataRoomSnapshotId?.trim() || null,
    artifact_snapshot_id: snapshot.id,
  };

  const subRes = targetSubId
    ? await db()
        .from<UnifiedFoundationRfpSubmissionRow>('foundation_rfp_submissions')
        .update(subPayload)
        .eq('id', targetSubId)
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .select(UNIFIED_SUBMISSION_COLS)
        .single()
    : await db()
        .from<UnifiedFoundationRfpSubmissionRow>('foundation_rfp_submissions')
        .insert({
          ...subPayload,
          rfp_id: input.rfpId?.trim() || null,
          foundation_principal_id: counterpartyId,
          nonprofit_id: nonprofitId,
          source_system: 'mindlight',
          source_record_id: grantAppId,
        })
        .select(UNIFIED_SUBMISSION_COLS)
        .single();

  if (subRes.error || !subRes.data) {
    return {
      data: null,
      error: asClearinghouseError(subRes.error, 'Failed to upsert foundation RFP submission.'),
    };
  }

  return {
    data: {
      snapshot,
      grantApplication: appRes.data,
      foundationSubmission: subRes.data,
      deliveryMode: 'bilateral_foundation_gms',
    },
    error: null,
  };
}
