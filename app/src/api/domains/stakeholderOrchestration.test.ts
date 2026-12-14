import { describe, expect, it } from 'vitest';
import {
  BILATERAL_RELATIONSHIP_KINDS,
  MULTI_STAKEHOLDER_ORCHESTRATION_FLAG,
  ROLE_DOOR_KINDS,
  STAKEHOLDER_CARD_CATALOG,
  STAKEHOLDER_INVITE_BASE_URL,
  STAKEHOLDER_PRINCIPAL_KINDS,
  assertZeroPiiPassInput,
  buildStakeholderInviteUrl,
  buildViewerPrincipalEnvelope,
  clearinghouseApi,
  computeShiftHoldReceiptDigest,
  envelopeToPhilSignals,
  evaluatePassMccAuthorization,
  getStakeholderSettingsNavGroups,
  hashStakeholderInviteToken,
  inferCsvStore,
  isDashboardEligibleStakeholder,
  parseSettingsDeepLink,
  resolveRoleDoorBootstrap,
  resolveRoomLayout,
  resolveWorkspaceScope,
  roleDoorOnboardingApi,
  roomsForStakeholder,
  stakeholderOrchestrationApi,
  stakeholderPrincipalsApi,
  stakeholderSettingsDataApi,
  stakeholderWorkspacesApi,
  toSettingsDeepLink,
} from '../index';

describe('stakeholderOrchestration @api barrel integration', () => {
  it('exposes the dark flag and unified orchestration facade from @api', () => {
    expect(MULTI_STAKEHOLDER_ORCHESTRATION_FLAG).toBe('multi_stakeholder_orchestration_v1');
    expect(stakeholderOrchestrationApi.flag).toBe(MULTI_STAKEHOLDER_ORCHESTRATION_FLAG);
    expect(stakeholderOrchestrationApi.principals).toBe(stakeholderPrincipalsApi);
    expect(stakeholderOrchestrationApi.clearinghouse).toBe(clearinghouseApi);
    expect(stakeholderOrchestrationApi.workspaces).toBe(stakeholderWorkspacesApi);
    expect(stakeholderOrchestrationApi.onboarding).toBe(roleDoorOnboardingApi);
    expect(stakeholderOrchestrationApi.settings).toBe(stakeholderSettingsDataApi);
  });

  it('exports Cell 1 principal constants and mindlight.studio invite helpers', async () => {
    expect(STAKEHOLDER_PRINCIPAL_KINDS).toEqual([
      'nonprofit',
      'board',
      'foundation',
      'corporate',
      'donor',
      'beneficiary',
    ]);
    expect(BILATERAL_RELATIONSHIP_KINDS).toContain('foundation_grantee_room');
    expect(STAKEHOLDER_INVITE_BASE_URL).toContain('mindlight.studio');

    const url = buildStakeholderInviteUrl('tok_abc123', 'foundation');
    expect(url).toContain('https://mindlight.studio');
    expect(url).toContain('tok_abc123');

    const digest = await hashStakeholderInviteToken('tok_abc123');
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it('exports Cell 2 clearinghouse receipt hashing and zero-PII MCC checks', async () => {
    const digest = await computeShiftHoldReceiptDigest({
      holdId: '00000000-0000-4000-8000-000000000011',
      corporatePrincipalId: '00000000-0000-4000-8000-000000000012',
      nonprofitId: 'mind-light-test-nonprofit',
      shiftStartsAt: '2026-12-12T17:00:00.000Z',
      spotsHeld: 15,
      stagedGrantCents: 250000,
      ab488Verified: true,
      approvedBy: '00000000-0000-4000-8000-000000000013',
    });
    expect(digest).toMatch(/^[0-9a-f]{64}$/);

    expect(() =>
      assertZeroPiiPassInput({
        beneficiaryPrincipalId: '00000000-0000-4000-8000-000000000021',
        sponsoringNonprofitId: 'mind-light-test-nonprofit',
        programLabel: 'Pantry Transit Support',
        allowanceCents: 15000,
      }),
    ).not.toThrow();

    const result = evaluatePassMccAuthorization(
      {
        id: '00000000-0000-4000-8000-000000000031',
        beneficiary_principal_id: '00000000-0000-4000-8000-000000000021',
        sponsoring_nonprofit_id: 'mind-light-test-nonprofit',
        tenant_id: 'mind-light-test-nonprofit',
        program_label: 'Pantry Transit Support',
        allowed_mcc_categories: ['grocery', 'transit'],
        allowance_cents: 15000,
        remaining_cents: 15000,
        pass_status: 'active',
        expires_at: null,
        zero_pii_attestation: true,
        created_at: '2026-12-05T21:00:00.000Z',
        updated_at: '2026-12-05T21:00:00.000Z',
        deleted_at: null,
      },
      { mccCategory: 'grocery', requestedCents: 4500 },
    );
    expect(result.allowed).toBe(true);
    expect(result.reason_code).toBe('AUTHORIZED');
    expect(result.zero_pii_verified).toBe(true);
  });

  it('exports Cell 3 CSV store inference, 6-stakeholder card catalog, and Phil envelope', () => {
    const inferred = inferCsvStore(
      'Organization,Award Amount,Due Date\nOak Street,$25000,2026-12-15',
    );
    expect(inferred.columns.map((c) => c.type)).toEqual(['text', 'currency', 'date']);
    expect(inferred.rows).toHaveLength(1);

    for (const kind of STAKEHOLDER_PRINCIPAL_KINDS) {
      expect(STAKEHOLDER_CARD_CATALOG[kind].primaryRooms.length).toBeGreaterThan(0);
      expect(roomsForStakeholder(kind).length).toBeGreaterThan(0);
    }
  });

  it('exports Cell 4 role-door bootstrap and settings deep-link helpers', () => {
    expect(ROLE_DOOR_KINDS).toHaveLength(6);
    const nonprofitBoot = resolveRoleDoorBootstrap({ typeParam: 'nonprofit' });
    expect(nonprofitBoot.targetPath).toBe('/onboarding');
    expect(nonprofitBoot.requiresEinClaim).toBe(true);

    for (const door of ['board', 'foundation', 'corporate', 'donor', 'beneficiary'] as const) {
      const resolved = resolveRoleDoorBootstrap({ typeParam: door });
      expect(resolved.targetPath).toBe('/dashboard');
      expect(resolved.requiresEinClaim).toBe(false);
      expect(resolved.trapsInEinClaim).toBe(false);

      const groups = getStakeholderSettingsNavGroups(door);
      expect(groups.length).toBe(6);
    }

    const link = toSettingsDeepLink('integrations');
    expect(link).toBe('settings:integrations');
    expect(parseSettingsDeepLink(link)).toBe('integrations');
  });

  it('composes onboarding -> null-nonprofit scope -> room layout -> Phil envelope end to end', () => {
    const door = resolveRoleDoorBootstrap({ typeParam: 'foundation' });
    expect(door.targetPath).toBe('/dashboard');

    expect(
      isDashboardEligibleStakeholder({
        identityType: door.door,
        hasActivePrincipalMembership: true,
        multiStakeholderFlagEnabled: false,
      }),
    ).toBe(true);

    const scope = resolveWorkspaceScope({
      nonprofitId: null,
      activePrincipalId: 'pr-bay-area-civic',
      targetNonprofitId: null,
    });
    expect(scope).toEqual({
      workspaceScopeId: 'pr-bay-area-civic',
      scopeKind: 'principal',
      effectiveNonprofitId: null,
      canMountSceneOverlays: true,
    });

    const rooms = roomsForStakeholder('foundation');
    const primaryRoom = rooms[0];
    expect(primaryRoom).toBeDefined();

    const cards = resolveRoomLayout(primaryRoom, []);
    expect(cards.length).toBeGreaterThan(0);

    const envelope = buildViewerPrincipalEnvelope({
      principalKind: 'foundation',
      principalId: 'pr-bay-area-civic',
      nonprofitId: scope.effectiveNonprofitId,
      targetNonprofitId: null,
      roleTier: 'owner',
      activeRoom: primaryRoom.key,
      grantedScopes: ['grantee_room:read'],
    });
    expect(envelope.nullNonprofitSafe).toBe(true);
    expect(envelope.workspaceScopeId).toBe('pr-bay-area-civic');
    expect(envelope.scopeKind).toBe('principal');
    expect(envelope.targetNonprofitId).toBeNull();
    expect(envelope.visibleCardKeys).toEqual(cards.map((card) => card.definition.key));

    const signals = envelopeToPhilSignals(envelope);
    expect(signals.viewer_principal_kind).toBe('foundation');
    expect(signals.viewer_workspace_scope_id).toBe('pr-bay-area-civic');
    expect(signals.viewer_null_nonprofit_safe).toBe(true);
  });
});
