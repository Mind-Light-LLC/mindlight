import { describe, expect, it } from 'vitest';
import {
  mapActionCardRow,
  mapCardShareRow,
  mapPageShareRow,
  mapPlacementRow,
  validateCardShareInput,
  validatePageShareInput,
} from './workspaceSharing';

describe('validateCardShareInput', () => {
  it('blocks sharing confidential cards across workspaces or external principals', () => {
    const err = validateCardShareInput({
      ownerScopeId: 'np-1',
      cardId: 'card-uuid-1',
      cardConfidentiality: 'restricted_never_share',
      targetScopeId: 'np-2',
      targetKind: 'nonprofit',
      bilateralGrantId: 'grant-uuid-1',
      shareMode: 'live_linked',
    });
    expect(err).toContain('Confidential cards cannot be shared');
  });

  it('requires a bilateralGrantId for live_linked shares to another nonprofit or principal', () => {
    const err = validateCardShareInput({
      ownerScopeId: 'np-1',
      cardId: 'card-uuid-1',
      cardConfidentiality: 'standard',
      targetScopeId: 'np-2',
      targetKind: 'nonprofit',
      shareMode: 'live_linked',
    });
    expect(err).toContain('bilateralGrantId');

    const okDescriptor = validateCardShareInput({
      ownerScopeId: 'np-1',
      cardId: 'card-uuid-1',
      cardConfidentiality: 'standard',
      targetScopeId: 'np-2',
      targetKind: 'nonprofit',
      shareMode: 'descriptor_only',
    });
    expect(okDescriptor).toBeNull();

    const okLiveWithGrant = validateCardShareInput({
      ownerScopeId: 'np-1',
      cardId: 'card-uuid-1',
      cardConfidentiality: 'standard',
      targetScopeId: 'fnd-uuid-1',
      targetKind: 'principal',
      bilateralGrantId: 'grant-uuid-1',
      shareMode: 'live_linked',
    });
    expect(okLiveWithGrant).toBeNull();
  });
});

describe('validatePageShareInput', () => {
  it('requires non-empty ownerScopeId, pageId, and targetScopeId', () => {
    expect(
      validatePageShareInput({
        ownerScopeId: 'np-1',
        pageId: '',
        targetScopeId: 'np-2',
        targetKind: 'nonprofit',
      }),
    ).toBeTruthy();

    expect(
      validatePageShareInput({
        ownerScopeId: 'np-1',
        pageId: 'page-uuid-1',
        targetScopeId: 'np-2',
        targetKind: 'nonprofit',
        accessLevel: 'interact',
      }),
    ).toBeNull();
  });
});

describe('row mappers', () => {
  it('maps workspace_action_cards, placements, card shares, and page shares cleanly', () => {
    const card = mapActionCardRow({
      id: 'card-uuid-1',
      owner_scope_id: 'np-1',
      contract_key: 'grants.deadlines',
      origin_card_id: null,
      confidentiality: 'standard',
      descriptor_config: { window: '30d' },
      status: 'active',
      created_at: '2026-12-10T21:00:00Z',
    });
    expect(card.id).toBe('card-uuid-1');
    expect(card.descriptorConfig).toEqual({ window: '30d' });

    const placement = mapPlacementRow({
      id: 'pl-uuid-1',
      workspace_scope_id: 'np-1',
      page_id: 'page-uuid-1',
      card_id: 'card-uuid-1',
      grid_slot: { colSpan: 2, rowSpan: 1, order: 0 },
      discarded_at: '2026-12-10T21:30:00Z',
      created_at: '2026-12-10T21:00:00Z',
    });
    expect(placement.discardedAt).toBe('2026-12-10T21:30:00Z');

    const cardShare = mapCardShareRow({
      id: 'cs-uuid-1',
      owner_scope_id: 'np-1',
      card_id: 'card-uuid-1',
      target_scope_id: 'np-2',
      target_kind: 'nonprofit',
      bilateral_grant_id: 'bg-1',
      share_mode: 'live_linked',
      access_level: 'interact',
      status: 'active',
      expires_at: null,
      created_at: '2026-12-10T21:00:00Z',
    });
    expect(cardShare.shareMode).toBe('live_linked');
    expect(cardShare.accessLevel).toBe('interact');

    const pageShare = mapPageShareRow({
      id: 'ps-uuid-1',
      owner_scope_id: 'np-1',
      page_id: 'page-uuid-1',
      target_scope_id: 'np-2',
      target_kind: 'nonprofit',
      bilateral_grant_id: 'bg-1',
      access_level: 'coordinate',
      status: 'active',
      expires_at: null,
      created_at: '2026-12-10T21:00:00Z',
    });
    expect(pageShare.accessLevel).toBe('coordinate');
  });
});
