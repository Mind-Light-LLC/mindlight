/**
 * Types, pure validators, and row mappers for Phase 3 Workspace Card & Page Sharing.
 * Backed by `20261211055110_workspace_card_and_page_sharing.sql`.
 * Zero `any`, zero em dashes.
 */

export type ShareTargetKind = 'nonprofit' | 'principal' | 'user';
export type CardConfidentialityLevel = 'standard' | 'restricted_never_share';
export type CardInstanceStatus = 'active' | 'discarded' | 'archived';
export type CardShareMode = 'live_linked' | 'descriptor_only';
export type CardShareAccessLevel = 'view' | 'interact';
export type PageShareAccessLevel = 'view' | 'interact' | 'coordinate';
export type ShareRecordStatus = 'active' | 'revoked';

export interface WorkspaceActionCardRecord {
  id: string;
  ownerScopeId: string;
  contractKey: string;
  originCardId: string | null;
  confidentiality: CardConfidentialityLevel;
  descriptorConfig: Record<string, unknown>;
  status: CardInstanceStatus;
  createdAt: string;
}

export interface WorkspaceCardPlacementRecord {
  id: string;
  workspaceScopeId: string;
  pageId: string;
  cardId: string;
  gridSlot: Record<string, unknown>;
  discardedAt: string | null;
  createdAt: string;
}

export interface WorkspaceCardShareRecord {
  id: string;
  ownerScopeId: string;
  cardId: string;
  targetScopeId: string;
  targetKind: ShareTargetKind;
  bilateralGrantId: string | null;
  shareMode: CardShareMode;
  accessLevel: CardShareAccessLevel;
  status: ShareRecordStatus;
  expiresAt: string | null;
  createdAt: string;
}

export interface WorkspacePageShareRecord {
  id: string;
  ownerScopeId: string;
  pageId: string;
  targetScopeId: string;
  targetKind: ShareTargetKind;
  bilateralGrantId: string | null;
  accessLevel: PageShareAccessLevel;
  status: ShareRecordStatus;
  expiresAt: string | null;
  createdAt: string;
}

export interface CreateCardShareInput {
  ownerScopeId: string;
  cardId: string;
  cardConfidentiality: CardConfidentialityLevel;
  targetScopeId: string;
  targetKind: ShareTargetKind;
  bilateralGrantId?: string | null;
  shareMode: CardShareMode;
  accessLevel?: CardShareAccessLevel;
  expiresAt?: string | null;
}

export interface CreatePageShareInput {
  ownerScopeId: string;
  pageId: string;
  targetScopeId: string;
  targetKind: ShareTargetKind;
  bilateralGrantId?: string | null;
  accessLevel?: PageShareAccessLevel;
  expiresAt?: string | null;
}

export interface ApiResult<T> {
  data: T | null;
  error: Error | null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function nullableStr(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** Pure pre-flight validation for individual card shares (mirrors DB constraints + confidentiality gate). */
export function validateCardShareInput(input: CreateCardShareInput): string | null {
  if (!input.ownerScopeId.trim() || !input.cardId.trim() || !input.targetScopeId.trim()) {
    return 'ownerScopeId, cardId, and targetScopeId are required.';
  }
  if (input.cardConfidentiality === 'restricted_never_share') {
    return 'Confidential cards cannot be shared across workspaces or external principals.';
  }
  if (
    input.shareMode === 'live_linked' &&
    input.targetKind !== 'user' &&
    !input.bilateralGrantId?.trim()
  ) {
    return 'Live-linked card shares to another nonprofit or principal require a bilateralGrantId.';
  }
  return null;
}

/** Pure pre-flight validation for workspace page shares. */
export function validatePageShareInput(input: CreatePageShareInput): string | null {
  if (!input.ownerScopeId.trim() || !input.pageId.trim() || !input.targetScopeId.trim()) {
    return 'ownerScopeId, pageId, and targetScopeId are required.';
  }
  return null;
}

export function mapActionCardRow(raw: unknown): WorkspaceActionCardRecord {
  const row = asRecord(raw);
  const conf =
    row.confidentiality === 'restricted_never_share' ? 'restricted_never_share' : 'standard';
  const status = row.status === 'discarded' || row.status === 'archived' ? row.status : 'active';
  return {
    id: str(row.id),
    ownerScopeId: str(row.owner_scope_id),
    contractKey: str(row.contract_key),
    originCardId: nullableStr(row.origin_card_id),
    confidentiality: conf,
    descriptorConfig: asRecord(row.descriptor_config),
    status,
    createdAt: str(row.created_at),
  };
}

export function mapPlacementRow(raw: unknown): WorkspaceCardPlacementRecord {
  const row = asRecord(raw);
  return {
    id: str(row.id),
    workspaceScopeId: str(row.workspace_scope_id),
    pageId: str(row.page_id),
    cardId: str(row.card_id),
    gridSlot: asRecord(row.grid_slot),
    discardedAt: nullableStr(row.discarded_at),
    createdAt: str(row.created_at),
  };
}

export function mapCardShareRow(raw: unknown): WorkspaceCardShareRecord {
  const row = asRecord(raw);
  const targetKind: ShareTargetKind =
    row.target_kind === 'nonprofit' || row.target_kind === 'principal' ? row.target_kind : 'user';
  const shareMode: CardShareMode =
    row.share_mode === 'live_linked' ? 'live_linked' : 'descriptor_only';
  const accessLevel: CardShareAccessLevel = row.access_level === 'interact' ? 'interact' : 'view';
  const status: ShareRecordStatus = row.status === 'revoked' ? 'revoked' : 'active';
  return {
    id: str(row.id),
    ownerScopeId: str(row.owner_scope_id),
    cardId: str(row.card_id),
    targetScopeId: str(row.target_scope_id),
    targetKind,
    bilateralGrantId: nullableStr(row.bilateral_grant_id),
    shareMode,
    accessLevel,
    status,
    expiresAt: nullableStr(row.expires_at),
    createdAt: str(row.created_at),
  };
}

export function mapPageShareRow(raw: unknown): WorkspacePageShareRecord {
  const row = asRecord(raw);
  const targetKind: ShareTargetKind =
    row.target_kind === 'nonprofit' || row.target_kind === 'principal' ? row.target_kind : 'user';
  const accessLevel: PageShareAccessLevel =
    row.access_level === 'coordinate' || row.access_level === 'interact'
      ? row.access_level
      : 'view';
  const status: ShareRecordStatus = row.status === 'revoked' ? 'revoked' : 'active';
  return {
    id: str(row.id),
    ownerScopeId: str(row.owner_scope_id),
    pageId: str(row.page_id),
    targetScopeId: str(row.target_scope_id),
    targetKind,
    bilateralGrantId: nullableStr(row.bilateral_grant_id),
    accessLevel,
    status,
    expiresAt: nullableStr(row.expires_at),
    createdAt: str(row.created_at),
  };
}
