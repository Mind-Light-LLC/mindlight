import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMPORTANT_TASK_POLICY,
  NON_BYPASSABLE_IMPORTANT_TASK_KINDS,
  canShareCard,
  isPlacementActive,
  requiresAuthenticatedVerification,
  type ActionCardContract,
  type ImportantTaskPolicy,
} from './actionCardContract';

const baseContract: ActionCardContract = {
  contractKey: 'grants.deadlines',
  title: 'Grant Deadlines',
  description: 'Upcoming submission deadlines',
  sourceKind: 'nonprofit_module',
  workspaceKinds: ['nonprofit'],
  roomKey: 'grants',
  requiredScopes: ['grants:read'],
  confidentiality: 'standard',
  actions: [],
  philTaskTemplateKey: 'grant_deadline_watch',
};

describe('requiresAuthenticatedVerification', () => {
  it('always requires authenticated verification for every non-bypassable important task kind', () => {
    const permissivePolicy: ImportantTaskPolicy = {
      extraImportantKinds: [],
      amountThresholdCents: null,
      actionOverrides: { submit_grant: false },
    };

    for (const kind of NON_BYPASSABLE_IMPORTANT_TASK_KINDS) {
      const result = requiresAuthenticatedVerification(
        {
          id: 'submit_grant',
          label: 'Submit',
          authority: 'direct_record_write',
          importantTaskKind: kind,
        },
        permissivePolicy,
      );
      expect(result.required).toBe(true);
      expect(result.reason).toContain(kind);
    }
  });

  it('respects nonprofit-configurable extraImportantKinds, actionOverrides, and amount thresholds', () => {
    const customPolicy: ImportantTaskPolicy = {
      extraImportantKinds: ['volunteer_shift_confirm'],
      amountThresholdCents: 50_000,
      actionOverrides: { 'donors.tag': true },
    };

    expect(
      requiresAuthenticatedVerification(
        {
          id: 'shifts.confirm',
          label: 'Confirm shift',
          authority: 'direct_record_write',
          importantTaskKind: 'volunteer_shift_confirm',
        },
        customPolicy,
      ).required,
    ).toBe(true);

    expect(
      requiresAuthenticatedVerification(
        {
          id: 'donors.tag',
          label: 'Tag donor',
          authority: 'direct_record_write',
        },
        customPolicy,
      ).required,
    ).toBe(true);

    expect(
      requiresAuthenticatedVerification(
        {
          id: 'donors.log_gift',
          label: 'Log gift',
          authority: 'direct_record_write',
          estimatedAmountCents: 50_000,
        },
        customPolicy,
      ).required,
    ).toBe(true);

    expect(
      requiresAuthenticatedVerification(
        {
          id: 'donors.log_gift',
          label: 'Log small gift',
          authority: 'direct_record_write',
          estimatedAmountCents: 10_000,
        },
        customPolicy,
      ).required,
    ).toBe(false);
  });

  it('requires authenticated verification for governed_approve actions by default', () => {
    const result = requiresAuthenticatedVerification(
      { id: 'csr.approve_match', label: 'Approve match', authority: 'governed_approve' },
      DEFAULT_IMPORTANT_TASK_POLICY,
    );
    expect(result.required).toBe(true);
  });
});

describe('isPlacementActive and canShareCard', () => {
  it('treats placements with null discardedAt as active and timestamped ones as discarded', () => {
    expect(
      isPlacementActive({
        placementId: 'pl-1',
        pageId: 'pg-1',
        cardId: 'cd-1',
        discardedAt: null,
      }),
    ).toBe(true);
    expect(
      isPlacementActive({
        placementId: 'pl-2',
        pageId: 'pg-1',
        cardId: 'cd-1',
        discardedAt: '2026-12-10T21:00:00Z',
      }),
    ).toBe(false);
  });

  it('refuses sharing confidential cards under any share mode', () => {
    const confidential: ActionCardContract = {
      ...baseContract,
      confidentiality: 'restricted_never_share',
    };
    expect(canShareCard(confidential, 'live_linked').allowed).toBe(false);
    expect(canShareCard(confidential, 'descriptor_only').allowed).toBe(false);
  });

  it('requires explicit scopes for live_linked shares but allows descriptor_only shares', () => {
    const noScopes: ActionCardContract = { ...baseContract, requiredScopes: [] };
    expect(canShareCard(noScopes, 'live_linked').allowed).toBe(false);
    expect(canShareCard(noScopes, 'descriptor_only').allowed).toBe(true);
    expect(canShareCard(baseContract, 'live_linked').allowed).toBe(true);
  });
});
