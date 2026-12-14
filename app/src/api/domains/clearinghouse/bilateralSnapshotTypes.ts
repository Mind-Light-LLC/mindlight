/**
 * Bilateral Artifact Snapshot Spine and Unified Grant/GMS types (Wave 2 Cell 2B).
 * Mirrors `20261209185812_bilateral_artifact_snapshots_and_unified_grants.sql`.
 * Zero `any`, zero em dashes.
 */

import type { FoundationRfpSubmissionStatus } from './foundationGmsTypes';

export const BILATERAL_ARTIFACT_KINDS = [
  'formal_letter_loi',
  'full_grant_proposal',
  'financial_schedule',
  'funder_progress_report',
  'board_packet',
  'annual_impact_report',
  'data_room_bundle',
] as const;

export type BilateralArtifactKind = (typeof BILATERAL_ARTIFACT_KINDS)[number];

export const BILATERAL_VISIBILITY_STATES = [
  'draft',
  'frozen_private',
  'shared_bilateral',
  'revoked',
] as const;

export type BilateralVisibilityState = (typeof BILATERAL_VISIBILITY_STATES)[number];

export type GrantSubmissionArtifactKind = Extract<
  BilateralArtifactKind,
  'formal_letter_loi' | 'full_grant_proposal'
>;

export interface BilateralAttachmentManifestEntry {
  attachment_id: string;
  filename: string;
  mime_type: string;
  byte_length: number;
  sha256: string;
  storage_path?: string | null;
}

export interface BilateralSnapshotContentPayload {
  canonicalDocumentAst: Record<string, unknown>;
  structuredSchedules?: Record<string, unknown>;
  attachmentManifest?: readonly unknown[];
}

export interface BilateralArtifactSnapshot {
  id: string;
  issuer_nonprofit_id: string | null;
  issuer_principal_id: string | null;
  counterparty_principal_id: string | null;
  tenant_id: string;
  artifact_kind: BilateralArtifactKind;
  visibility_state: BilateralVisibilityState;
  title: string;
  version_number: number;
  canonical_document_ast: Record<string, unknown>;
  structured_schedules: Record<string, unknown>;
  attachment_manifest: unknown[];
  content_sha256: string;
  approved_by: string | null;
  approved_at: string | null;
  shared_at: string | null;
  source_system: string;
  source_record_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface FreezeBilateralArtifactSnapshotInput {
  snapshotId?: string;
  issuerNonprofitId?: string | null;
  issuerPrincipalId?: string | null;
  counterpartyPrincipalId?: string | null;
  artifactKind: BilateralArtifactKind;
  title: string;
  versionNumber?: number;
  canonicalDocumentAst: Record<string, unknown>;
  structuredSchedules?: Record<string, unknown>;
  attachmentManifest?: readonly unknown[];
  shareImmediately?: boolean;
  sourceSystem?: string;
  sourceRecordId?: string | null;
}

export interface ShareSnapshotWithCounterpartyInput {
  snapshotId: string;
  counterpartyPrincipalId: string;
}

export interface RevokeBilateralSnapshotInput {
  snapshotId: string;
}

export interface ListIssuerSnapshotsInput {
  issuerNonprofitId?: string | null;
  issuerPrincipalId?: string | null;
  artifactKind?: BilateralArtifactKind;
}

export interface ListCounterpartySnapshotsInput {
  counterpartyPrincipalId: string;
  artifactKind?: BilateralArtifactKind;
}

export interface SubmitUnifiedGrantSnapshotInput {
  nonprofitId: string;
  grantApplicationId: string;
  title: string;
  artifactKind?: GrantSubmissionArtifactKind;
  versionNumber?: number;
  canonicalDocumentAst: Record<string, unknown>;
  structuredSchedules?: Record<string, unknown>;
  attachmentManifest?: readonly unknown[];
  counterpartyPrincipalId?: string | null;
  rfpId?: string | null;
  existingSubmissionId?: string | null;
  programArea?: string | null;
  requestedAmountCents?: number;
  dataRoomSnapshotId?: string | null;
  markApplicationSubmitted?: boolean;
}

export interface UnifiedGrantApplicationRow {
  id: string;
  nonprofit_id: string | null;
  grant_opportunity_id: string | null;
  status: string | null;
  title: string | null;
  funder_name: string | null;
  funder_principal_id: string | null;
  latest_snapshot_id: string | null;
  approved_by_user: string | null;
  approved_at: string | null;
  submitted_date: string | null;
  updated_at: string | null;
}

export interface UnifiedFoundationRfpSubmissionRow {
  id: string;
  rfp_id: string | null;
  foundation_principal_id: string;
  nonprofit_id: string;
  tenant_id: string;
  submission_title: string;
  program_area: string | null;
  requested_amount_cents: number;
  status: FoundationRfpSubmissionStatus;
  submitted_by: string | null;
  submitted_at: string | null;
  narrative_payload: Record<string, unknown>;
  budget_payload: Record<string, unknown>;
  data_room_snapshot_id: string | null;
  artifact_snapshot_id: string | null;
  source_system: string;
  source_record_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type UnifiedGrantDeliveryMode = 'off_platform_export_only' | 'bilateral_foundation_gms';

export interface UnifiedGrantSnapshotSubmissionResult {
  snapshot: BilateralArtifactSnapshot;
  grantApplication: UnifiedGrantApplicationRow;
  foundationSubmission: UnifiedFoundationRfpSubmissionRow | null;
  deliveryMode: UnifiedGrantDeliveryMode;
}
