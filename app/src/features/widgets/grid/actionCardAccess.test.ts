import { describe, expect, it } from 'vitest';
import { evaluateActionCardAccess } from './actionCardAccess';
import type { ActionCardContract } from './actionCardContract';

const grantsContract: ActionCardContract = {
  contractKey: 'grants.milestones',
  title: 'Grant Milestones',
  description: 'Milestone evidence and tranche status',
  sourceKind: 'nonprofit_module',
  workspaceKinds: ['nonprofit'],
  roomKey: 'grants',
  requiredScopes: ['grants:read'],
  confidentiality: 'standard',
  actions: [
    {
      id: 'grants.add_note',
      label: 'Add note',
      authority: 'direct_record_write',
      requiredScopes: ['grants:write'],
    },
    {
      id: 'grants.submit',
      label: 'Submit grant',
      authority: 'governed_approve',
      importantTaskKind: 'grant_submission',
      requiredScopes: ['grants:submit'],
    },
  ],
  philTaskTemplateKey: 'grant_deadline_watch',
};

describe('evaluateActionCardAccess', () => {
  it('blocks discarded card placements cleanly', () => {
    const res = evaluateActionCardAccess(grantsContract, {
      principalKind: 'nonprofit',
      principalId: 'np-1',
      isExternalShare: false,
      grantedScopes: [],
      placement: {
        placementId: 'pl-1',
        pageId: 'pg-1',
        cardId: 'cd-1',
        discardedAt: '2026-12-10T21:00:00Z',
      },
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('placement_discarded');
  });

  it('fails closed on confidential cards for external shares and board seats', () => {
    const survivorCard: ActionCardContract = {
      ...grantsContract,
      contractKey: 'programs.survivor_intake',
      confidentiality: 'restricted_never_share',
    };

    const boardRes = evaluateActionCardAccess(survivorCard, {
      principalKind: 'board',
      principalId: 'board-1',
      isExternalShare: false,
      grantedScopes: ['programs:read'],
    });
    expect(boardRes.allowed).toBe(false);
    expect(boardRes.reason).toBe('confidential_never_share');

    const externalRes = evaluateActionCardAccess(survivorCard, {
      principalKind: 'foundation',
      principalId: 'fnd-1',
      isExternalShare: true,
      grantedScopes: ['programs:read'],
    });
    expect(externalRes.allowed).toBe(false);
    expect(externalRes.reason).toBe('confidential_never_share');
  });

  it('permits live-linked cross-org card shares when bilateral scopes are satisfied', () => {
    const res = evaluateActionCardAccess(grantsContract, {
      principalKind: 'foundation',
      principalId: 'fnd-1',
      isExternalShare: true,
      grantedScopes: ['grants:read', 'grants:write'],
      cardShare: {
        shareId: 'sh-1',
        cardId: 'cd-1',
        targetPrincipalOrUserId: 'fnd-1',
        bilateralGrantId: 'bg-1',
        shareMode: 'live_linked',
        accessLevel: 'interact',
      },
    });

    expect(res.allowed).toBe(true);
    expect(res.readOnly).toBe(false);
    expect(res.allowedActionIds).toEqual(['grants.add_note']);
    expect(res.verificationRequiredActionIds).toEqual([]);
  });

  it('flags actions that require authenticated verification for internal nonprofit operators', () => {
    const res = evaluateActionCardAccess(grantsContract, {
      principalKind: 'nonprofit',
      principalId: 'np-1',
      isExternalShare: false,
      grantedScopes: [],
    });

    expect(res.allowed).toBe(true);
    expect(res.allowedActionIds).toEqual(['grants.add_note', 'grants.submit']);
    expect(res.verificationRequiredActionIds).toEqual(['grants.submit']);
  });
});
