import { describe, expect, it } from 'vitest';
import {
  mapActionCardRow,
  mapCardShareRow,
  mapPageShareRow,
  mapPlacementRow,
  validateCardShareInput,
  validatePageShareInput,
} from './workspaceSharingModels';

describe('workspaceSharingModels', () => {
  it('validates card share and page share inputs against confidentiality and bilateral grant rules', () => {
    expect(
      validateCardShareInput({
        ownerScopeId: '',
        cardId: 'card-1',
        cardConfidentiality: 'standard',
        targetScopeId: 'np-2',
        targetKind: 'nonprofit',
        shareMode: 'descriptor_only',
      }),
    ).toContain('required');

    expect(
      validateCardShareInput({
        ownerScopeId: 'np-1',
        cardId: 'card-1',
        cardConfidentiality: 'restricted_never_share',
        targetScopeId: 'user-1',
        targetKind: 'user',
        shareMode: 'live_linked',
      }),
    ).toContain('Confidential cards cannot be shared');

    expect(
      validateCardShareInput({
        ownerScopeId: 'np-1',
        cardId: 'card-1',
        cardConfidentiality: 'standard',
        targetScopeId: 'user-1',
        targetKind: 'user',
        shareMode: 'live_linked',
      }),
    ).toBeNull();

    expect(
      validatePageShareInput({
        ownerScopeId: 'np-1',
        pageId: 'page-1',
        targetScopeId: 'np-2',
        targetKind: 'nonprofit',
      }),
    ).toBeNull();
  });

  it('normalizes fallback defaults when mapping untrusted row payloads', () => {
    const card = mapActionCardRow({
      id: 'c-1',
      owner_scope_id: 'np-1',
      contract_key: 'grants.pipeline',
      confidentiality: 'restricted_never_share',
      status: 'archived',
      descriptor_config: null,
      created_at: '2026-12-11T00:00:00Z',
    });
    expect(card.confidentiality).toBe('restricted_never_share');
    expect(card.status).toBe('archived');
    expect(card.descriptorConfig).toEqual({});

    const placement = mapPlacementRow({
      id: 'p-1',
      workspace_scope_id: 'np-1',
      page_id: 'pg-1',
      card_id: 'c-1',
      grid_slot: ['invalid'],
    });
    expect(placement.gridSlot).toEqual({});
    expect(placement.discardedAt).toBeNull();

    const cardShare = mapCardShareRow({
      id: 'cs-1',
      owner_scope_id: 'np-1',
      card_id: 'c-1',
      target_scope_id: 'u-1',
      target_kind: 'user',
      share_mode: 'descriptor_only',
      access_level: 'view',
      status: 'revoked',
    });
    expect(cardShare.status).toBe('revoked');
    expect(cardShare.targetKind).toBe('user');

    const pageShare = mapPageShareRow({
      id: 'ps-1',
      owner_scope_id: 'np-1',
      page_id: 'pg-1',
      target_scope_id: 'p-1',
      target_kind: 'principal',
      access_level: 'interact',
      status: 'active',
    });
    expect(pageShare.targetKind).toBe('principal');
    expect(pageShare.accessLevel).toBe('interact');
  });
});
