/**
 * Bilateral Artifact Snapshot Spine API (Wave 2 Cell 2B).
 * Content-addressed SHA-256 freezing, asymmetric bilateral sharing/revocation,
 * and unified off-platform + foundation GMS grant submission over one snapshot.
 * Zero `any`, zero em dashes.
 */
import type { ApiResponse } from '../../apiClientTypes';
import { asClearinghouseError } from './types';
import {
  canonicalizeSnapshotJson,
  computeBilateralSnapshotSha256,
  verifyBilateralSnapshotIntegrity,
} from './bilateralSnapshotHash';
import {
  SNAPSHOT_COLS,
  freezeBilateralArtifactSnapshot,
  requireSnapshotUserId,
  snapshotDb,
  snapshotFail,
} from './bilateralSnapshotFreeze';
import { submitUnifiedGrantSnapshot } from './unifiedGrantSnapshotApi';
import type {
  BilateralArtifactSnapshot,
  ListCounterpartySnapshotsInput,
  ListIssuerSnapshotsInput,
  RevokeBilateralSnapshotInput,
  ShareSnapshotWithCounterpartyInput,
} from './bilateralSnapshotTypes';

export {
  canonicalizeSnapshotJson,
  computeBilateralSnapshotSha256,
  freezeBilateralArtifactSnapshot,
  submitUnifiedGrantSnapshot,
  verifyBilateralSnapshotIntegrity,
};

export async function shareSnapshotWithCounterparty(
  input: ShareSnapshotWithCounterpartyInput,
): Promise<ApiResponse<BilateralArtifactSnapshot>> {
  const snapshotId = input.snapshotId.trim();
  const counterpartyId = input.counterpartyPrincipalId.trim();
  if (!snapshotId || !counterpartyId) {
    return snapshotFail('snapshotId and counterpartyPrincipalId are required.');
  }
  const userRes = await requireSnapshotUserId('share a bilateral artifact snapshot');
  if (userRes.error) return { data: null, error: userRes.error };

  const loaded = await snapshotDb()
    .from<BilateralArtifactSnapshot>('bilateral_artifact_snapshots')
    .select(SNAPSHOT_COLS)
    .eq('id', snapshotId)
    .is('deleted_at', null)
    .maybeSingle();
  if (loaded.error) return { data: null, error: asClearinghouseError(loaded.error) };
  if (!loaded.data) return snapshotFail('Bilateral artifact snapshot not found.');
  if (loaded.data.visibility_state === 'draft') {
    return snapshotFail('Draft snapshot must be frozen with human approval before sharing.');
  }
  if (loaded.data.visibility_state === 'revoked') {
    return snapshotFail('Revoked snapshot cannot be re-shared; freeze a new version instead.');
  }
  if (loaded.data.visibility_state === 'shared_bilateral') {
    return loaded.data.counterparty_principal_id === counterpartyId
      ? { data: loaded.data, error: null }
      : snapshotFail('Snapshot is already shared with a different counterparty principal.');
  }

  const updated = await snapshotDb()
    .from<BilateralArtifactSnapshot>('bilateral_artifact_snapshots')
    .update({
      counterparty_principal_id: counterpartyId,
      visibility_state: 'shared_bilateral',
      shared_at: new Date().toISOString(),
    })
    .eq('id', snapshotId)
    .eq('visibility_state', 'frozen_private')
    .is('deleted_at', null)
    .select(SNAPSHOT_COLS)
    .maybeSingle();
  return updated.error || !updated.data
    ? { data: null, error: asClearinghouseError(updated.error, 'Snapshot share failed.') }
    : { data: updated.data, error: null };
}

export async function revokeBilateralSnapshot(
  input: string | RevokeBilateralSnapshotInput,
): Promise<ApiResponse<BilateralArtifactSnapshot>> {
  const snapshotId = (typeof input === 'string' ? input : input.snapshotId).trim();
  if (!snapshotId) return snapshotFail('snapshotId is required.');
  const userRes = await requireSnapshotUserId('revoke a bilateral artifact snapshot');
  if (userRes.error) return { data: null, error: userRes.error };

  const loaded = await snapshotDb()
    .from<BilateralArtifactSnapshot>('bilateral_artifact_snapshots')
    .select(SNAPSHOT_COLS)
    .eq('id', snapshotId)
    .is('deleted_at', null)
    .maybeSingle();
  if (loaded.error) return { data: null, error: asClearinghouseError(loaded.error) };
  if (!loaded.data) return snapshotFail('Bilateral artifact snapshot not found.');
  if (loaded.data.visibility_state === 'draft') {
    return snapshotFail('Draft snapshot has not been frozen or shared and cannot be revoked.');
  }
  if (loaded.data.visibility_state === 'revoked') return { data: loaded.data, error: null };

  const updated = await snapshotDb()
    .from<BilateralArtifactSnapshot>('bilateral_artifact_snapshots')
    .update({ visibility_state: 'revoked' })
    .eq('id', snapshotId)
    .is('deleted_at', null)
    .select(SNAPSHOT_COLS)
    .maybeSingle();
  return updated.error || !updated.data
    ? { data: null, error: asClearinghouseError(updated.error, 'Snapshot revoke failed.') }
    : { data: updated.data, error: null };
}

export async function listSnapshotsForIssuer(
  scope: ListIssuerSnapshotsInput,
): Promise<ApiResponse<BilateralArtifactSnapshot[]>> {
  const nonprofitId = scope.issuerNonprofitId?.trim() || '';
  const principalId = scope.issuerPrincipalId?.trim() || '';
  if (!nonprofitId && !principalId) {
    return snapshotFail('Either issuerNonprofitId or issuerPrincipalId is required.');
  }
  let q = snapshotDb()
    .from<BilateralArtifactSnapshot>('bilateral_artifact_snapshots')
    .select(SNAPSHOT_COLS)
    .is('deleted_at', null);
  if (nonprofitId) q = q.eq('issuer_nonprofit_id', nonprofitId);
  if (principalId) q = q.eq('issuer_principal_id', principalId);
  if (scope.artifactKind) q = q.eq('artifact_kind', scope.artifactKind);
  const res = await q.order('created_at', { ascending: false }).limit(200);
  return res.error
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data ?? [], error: null };
}

export async function listSharedSnapshotsForCounterparty(
  input: string | ListCounterpartySnapshotsInput,
): Promise<ApiResponse<BilateralArtifactSnapshot[]>> {
  const counterpartyId = (typeof input === 'string' ? input : input.counterpartyPrincipalId).trim();
  const artifactKind = typeof input === 'string' ? undefined : input.artifactKind;
  if (!counterpartyId) return snapshotFail('counterpartyPrincipalId is required.');
  let q = snapshotDb()
    .from<BilateralArtifactSnapshot>('bilateral_artifact_snapshots')
    .select(SNAPSHOT_COLS)
    .eq('counterparty_principal_id', counterpartyId)
    .eq('visibility_state', 'shared_bilateral')
    .is('deleted_at', null);
  if (artifactKind) q = q.eq('artifact_kind', artifactKind);
  const res = await q.order('shared_at', { ascending: false }).limit(200);
  return res.error
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data ?? [], error: null };
}

export const bilateralSnapshotsApi = {
  canonicalizeSnapshotJson,
  computeBilateralSnapshotSha256,
  verifyBilateralSnapshotIntegrity,
  freezeBilateralArtifactSnapshot,
  shareSnapshotWithCounterparty,
  revokeBilateralSnapshot,
  listSnapshotsForIssuer,
  listSharedSnapshotsForCounterparty,
  submitUnifiedGrantSnapshot,
};
