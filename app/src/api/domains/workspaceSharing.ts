import api from '@api/client';
import {
  mapActionCardRow,
  mapCardShareRow,
  mapPageShareRow,
  mapPlacementRow,
  validateCardShareInput,
  validatePageShareInput,
  type ApiResult,
  type CardConfidentialityLevel,
  type CreateCardShareInput,
  type CreatePageShareInput,
  type WorkspaceActionCardRecord,
  type WorkspaceCardPlacementRecord,
  type WorkspaceCardShareRecord,
  type WorkspacePageShareRecord,
} from './workspaceSharingModels';

export * from './workspaceSharingModels';

const ACTION_CARD_COLS =
  'id, owner_scope_id, contract_key, origin_card_id, confidentiality, descriptor_config, status, created_at';
const PLACEMENT_COLS =
  'id, workspace_scope_id, page_id, card_id, grid_slot, discarded_at, created_at';
const CARD_SHARE_COLS =
  'id, owner_scope_id, card_id, target_scope_id, target_kind, bilateral_grant_id, share_mode, access_level, status, expires_at, created_at';
const PAGE_SHARE_COLS =
  'id, owner_scope_id, page_id, target_scope_id, target_kind, bilateral_grant_id, access_level, status, expires_at, created_at';
const DEFAULT_SHARED_PAGES_LIMIT = 200;

/**
 * First-class UUID Action Cards, Per-Workspace Placements (with soft-discard),
 * Individual Card Shares, and Cross-Org Workspace Page Shares (Phase 3).
 *
 * Backed by `20261211055110_workspace_card_and_page_sharing.sql`.
 * Every read and write runs under caller RLS (`stakeholder_scope_access` + `auth.uid()`).
 * No `any`, no em dashes.
 */
export const workspaceSharingApi = {
  async createActionCard(input: {
    ownerScopeId: string;
    contractKey: string;
    originCardId?: string | null;
    confidentiality?: CardConfidentialityLevel;
    descriptorConfig?: Record<string, unknown>;
  }): Promise<ApiResult<WorkspaceActionCardRecord>> {
    const { data, error } = await api.supabase
      .from('workspace_action_cards')
      .insert({
        owner_scope_id: input.ownerScopeId,
        contract_key: input.contractKey,
        origin_card_id: input.originCardId ?? null,
        confidentiality: input.confidentiality ?? 'standard',
        descriptor_config: input.descriptorConfig ?? {},
      })
      .select(ACTION_CARD_COLS)
      .single();
    if (error) return { data: null, error: new Error(error.message) };
    return { data: mapActionCardRow(data), error: null };
  },

  async placeCardOnPage(input: {
    workspaceScopeId: string;
    pageId: string;
    cardId: string;
    gridSlot?: Record<string, unknown>;
  }): Promise<ApiResult<WorkspaceCardPlacementRecord>> {
    const { data, error } = await api.supabase
      .from('workspace_card_placements')
      .upsert(
        {
          workspace_scope_id: input.workspaceScopeId,
          page_id: input.pageId,
          card_id: input.cardId,
          grid_slot: input.gridSlot ?? { colSpan: 2, rowSpan: 1, order: 0 },
          discarded_at: null,
        },
        { onConflict: 'page_id,card_id' },
      )
      .select(PLACEMENT_COLS)
      .single();
    if (error) return { data: null, error: new Error(error.message) };
    return { data: mapPlacementRow(data), error: null };
  },

  async discardCardPlacement(
    placementId: string,
  ): Promise<ApiResult<WorkspaceCardPlacementRecord>> {
    const { data, error } = await api.supabase
      .from('workspace_card_placements')
      .update({ discarded_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', placementId)
      .select(PLACEMENT_COLS)
      .single();
    if (error) return { data: null, error: new Error(error.message) };
    return { data: mapPlacementRow(data), error: null };
  },

  async shareActionCard(input: CreateCardShareInput): Promise<ApiResult<WorkspaceCardShareRecord>> {
    const validationError = validateCardShareInput(input);
    if (validationError) return { data: null, error: new Error(validationError) };

    const { data, error } = await api.supabase
      .from('workspace_card_shares')
      .insert({
        owner_scope_id: input.ownerScopeId,
        card_id: input.cardId,
        target_scope_id: input.targetScopeId,
        target_kind: input.targetKind,
        bilateral_grant_id: input.bilateralGrantId ?? null,
        share_mode: input.shareMode,
        access_level: input.accessLevel ?? 'view',
        expires_at: input.expiresAt ?? null,
      })
      .select(CARD_SHARE_COLS)
      .single();
    if (error) return { data: null, error: new Error(error.message) };
    return { data: mapCardShareRow(data), error: null };
  },

  async revokeActionCardShare(shareId: string): Promise<ApiResult<WorkspaceCardShareRecord>> {
    const { data, error } = await api.supabase
      .from('workspace_card_shares')
      .update({ status: 'revoked', updated_at: new Date().toISOString() })
      .eq('id', shareId)
      .select(CARD_SHARE_COLS)
      .single();
    if (error) return { data: null, error: new Error(error.message) };
    return { data: mapCardShareRow(data), error: null };
  },

  async shareWorkspacePage(
    input: CreatePageShareInput,
  ): Promise<ApiResult<WorkspacePageShareRecord>> {
    const validationError = validatePageShareInput(input);
    if (validationError) return { data: null, error: new Error(validationError) };

    const { data, error } = await api.supabase
      .from('workspace_page_shares')
      .insert({
        owner_scope_id: input.ownerScopeId,
        page_id: input.pageId,
        target_scope_id: input.targetScopeId,
        target_kind: input.targetKind,
        bilateral_grant_id: input.bilateralGrantId ?? null,
        access_level: input.accessLevel ?? 'view',
        expires_at: input.expiresAt ?? null,
      })
      .select(PAGE_SHARE_COLS)
      .single();
    if (error) return { data: null, error: new Error(error.message) };
    return { data: mapPageShareRow(data), error: null };
  },

  async revokeWorkspacePageShare(shareId: string): Promise<ApiResult<WorkspacePageShareRecord>> {
    const { data, error } = await api.supabase
      .from('workspace_page_shares')
      .update({ status: 'revoked', updated_at: new Date().toISOString() })
      .eq('id', shareId)
      .select(PAGE_SHARE_COLS)
      .single();
    if (error) return { data: null, error: new Error(error.message) };
    return { data: mapPageShareRow(data), error: null };
  },

  async listSharedPagesForTarget(
    targetScopeId: string,
    limit = DEFAULT_SHARED_PAGES_LIMIT,
  ): Promise<ApiResult<WorkspacePageShareRecord[]>> {
    const safeLimit = Math.max(1, Math.min(500, Math.trunc(limit)));
    const { data, error } = await api.supabase
      .from('workspace_page_shares')
      .select(PAGE_SHARE_COLS)
      .eq('target_scope_id', targetScopeId)
      .eq('status', 'active')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(safeLimit);
    if (error) return { data: null, error: new Error(error.message) };
    return { data: (Array.isArray(data) ? data : []).map(mapPageShareRow), error: null };
  },
};
