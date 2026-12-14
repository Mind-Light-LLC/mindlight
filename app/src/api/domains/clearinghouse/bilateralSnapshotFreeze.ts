/**
 * Atomic human-approved snapshot freeze helper for bilateral artifact snapshots.
 * Zero `any`, zero em dashes.
 */
import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import { asClearinghouseError, type ClearinghouseDbClient } from './types';
import { computeBilateralSnapshotSha256 } from './bilateralSnapshotHash';
import {
  BILATERAL_ARTIFACT_KINDS,
  type BilateralArtifactSnapshot,
  type FreezeBilateralArtifactSnapshotInput,
} from './bilateralSnapshotTypes';

export const SNAPSHOT_COLS =
  'id, issuer_nonprofit_id, issuer_principal_id, counterparty_principal_id, tenant_id, artifact_kind, visibility_state, title, version_number, canonical_document_ast, structured_schedules, attachment_manifest, content_sha256, approved_by, approved_at, shared_at, source_system, source_record_id, created_at, updated_at, deleted_at';

const VALID_KINDS: ReadonlySet<string> = new Set<string>(BILATERAL_ARTIFACT_KINDS);
export const snapshotDb = (): ClearinghouseDbClient =>
  api.supabase as unknown as ClearinghouseDbClient;
export const snapshotFail = <T>(message: string): ApiResponse<T> => ({
  data: null,
  error: new Error(message),
});

export async function requireSnapshotUserId(actionLabel: string): Promise<ApiResponse<string>> {
  const authRes = await snapshotDb().auth.getUser();
  const uid = authRes.data.user?.id?.trim() ?? '';
  if (authRes.error || !uid) return snapshotFail(`Sign in required to ${actionLabel}.`);
  return { data: uid, error: null };
}

export async function freezeBilateralArtifactSnapshot(
  input: FreezeBilateralArtifactSnapshotInput,
): Promise<ApiResponse<BilateralArtifactSnapshot>> {
  const title = input.title.trim();
  if (title.length < 1 || title.length > 240) {
    return snapshotFail('title must be between 1 and 240 characters.');
  }
  if (!VALID_KINDS.has(input.artifactKind)) {
    return snapshotFail(`Unsupported artifactKind '${String(input.artifactKind)}'.`);
  }
  const versionNumber = input.versionNumber ?? 1;
  if (!Number.isInteger(versionNumber) || versionNumber < 1) {
    return snapshotFail('versionNumber must be an integer >= 1.');
  }
  const issuerNonprofitId = input.issuerNonprofitId?.trim() || null;
  const issuerPrincipalId = input.issuerPrincipalId?.trim() || null;
  const counterpartyId = input.counterpartyPrincipalId?.trim() || null;
  const snapshotId = input.snapshotId?.trim() || '';
  if (!snapshotId && !issuerNonprofitId && !issuerPrincipalId) {
    return snapshotFail('Either issuerNonprofitId or issuerPrincipalId is required.');
  }
  if (input.shareImmediately && !counterpartyId) {
    return snapshotFail('counterpartyPrincipalId is required when shareImmediately is true.');
  }

  let contentSha256: string;
  try {
    contentSha256 = await computeBilateralSnapshotSha256({
      canonicalDocumentAst: input.canonicalDocumentAst,
      structuredSchedules: input.structuredSchedules,
      attachmentManifest: input.attachmentManifest,
    });
  } catch (err) {
    return { data: null, error: asClearinghouseError(err) };
  }

  const userRes = await requireSnapshotUserId('freeze a bilateral artifact snapshot');
  if (userRes.error || !userRes.data) return { data: null, error: userRes.error };
  const nowIso = new Date().toISOString();
  const visibility = input.shareImmediately ? 'shared_bilateral' : 'frozen_private';
  const schedules = input.structuredSchedules ?? {};
  const manifest = [...(input.attachmentManifest ?? [])];

  if (snapshotId) {
    const existing = await snapshotDb()
      .from<BilateralArtifactSnapshot>('bilateral_artifact_snapshots')
      .select(SNAPSHOT_COLS)
      .eq('id', snapshotId)
      .is('deleted_at', null)
      .maybeSingle();
    if (existing.error) return { data: null, error: asClearinghouseError(existing.error) };
    if (!existing.data) return snapshotFail('Bilateral artifact snapshot not found.');
    if (existing.data.visibility_state !== 'draft') {
      return snapshotFail(
        `Snapshot is already ${existing.data.visibility_state} and immutable; freeze a new version instead.`,
      );
    }
    const updated = await snapshotDb()
      .from<BilateralArtifactSnapshot>('bilateral_artifact_snapshots')
      .update({
        counterparty_principal_id: counterpartyId ?? existing.data.counterparty_principal_id,
        artifact_kind: input.artifactKind,
        visibility_state: visibility,
        title,
        version_number: versionNumber,
        canonical_document_ast: input.canonicalDocumentAst,
        structured_schedules: schedules,
        attachment_manifest: manifest,
        content_sha256: contentSha256,
        approved_by: userRes.data,
        approved_at: nowIso,
        shared_at: visibility === 'shared_bilateral' ? nowIso : null,
      })
      .eq('id', snapshotId)
      .eq('visibility_state', 'draft')
      .is('deleted_at', null)
      .select(SNAPSHOT_COLS)
      .maybeSingle();
    return updated.error || !updated.data
      ? { data: null, error: asClearinghouseError(updated.error, 'Snapshot freeze failed.') }
      : { data: updated.data, error: null };
  }

  const inserted = await snapshotDb()
    .from<BilateralArtifactSnapshot>('bilateral_artifact_snapshots')
    .insert({
      issuer_nonprofit_id: issuerNonprofitId,
      issuer_principal_id: issuerPrincipalId,
      counterparty_principal_id: counterpartyId,
      artifact_kind: input.artifactKind,
      visibility_state: visibility,
      title,
      version_number: versionNumber,
      canonical_document_ast: input.canonicalDocumentAst,
      structured_schedules: schedules,
      attachment_manifest: manifest,
      content_sha256: contentSha256,
      approved_by: userRes.data,
      approved_at: nowIso,
      shared_at: visibility === 'shared_bilateral' ? nowIso : null,
      source_system: input.sourceSystem?.trim() || 'mindlight',
      source_record_id: input.sourceRecordId?.trim() || null,
    })
    .select(SNAPSHOT_COLS)
    .single();
  return inserted.error || !inserted.data
    ? { data: null, error: asClearinghouseError(inserted.error) }
    : { data: inserted.data, error: null };
}
