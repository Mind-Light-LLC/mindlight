import { describe, expect, it } from 'vitest';
import {
  BACKBONE_CAPABILITIES_BY_HAT,
  buildViewerPrincipalEnvelope,
  envelopeToPhilSignals,
  resolveBackboneCapabilitiesForHat,
} from './philPrincipalEnvelope';

describe('philPrincipalEnvelope', () => {
  it('is null-nonprofit safe for a principal-only viewer and exposes corporate backbone caps', () => {
    const env = buildViewerPrincipalEnvelope({
      principalKind: 'corporate',
      principalId: 'p-1',
      nonprofitId: null,
      roleTier: 'admin',
      activeRoom: 'giving',
      grantedScopes: ['csr:match', 'CSR:MATCH', 'bad scope!', 'shifts:hold'],
      layouts: [{ cardKey: 'match-ledger', sizeSpan: '2x1', positionIndex: 0, hidden: true }],
    });
    expect(env).toMatchObject({
      principalKind: 'corporate',
      workspaceScopeId: 'p-1',
      scopeKind: 'principal',
      targetNonprofitId: null,
      activeRoom: 'giving',
      visibleCardKeys: [
        'csr-pool',
        'corp-employee-caps',
        'corp-payout-batches',
        'corp-department-matching',
      ],
      grantedScopes: ['csr:match', 'shifts:hold'],
      backboneCapabilities: [...(BACKBONE_CAPABILITIES_BY_HAT.corporate ?? [])],
      nullNonprofitSafe: true,
    });
    expect(env.backboneCapabilities).toContain('list_corporate_match_requests');
    expect(env.backboneCapabilities).toContain('check_nonprofit_vetting_standing');
    expect(env.backboneCapabilities).not.toContain('get_constituent_rollups');
  });

  it('exposes exact backbone capabilities per nonprofit, foundation, and corporate hat', () => {
    const nonprofitEnv = buildViewerPrincipalEnvelope({
      principalKind: 'nonprofit',
      nonprofitId: 'np-1',
    });
    expect(nonprofitEnv.backboneCapabilities).toContain('list_crm_organizations');
    expect(nonprofitEnv.backboneCapabilities).toContain('list_donation_credits');
    expect(nonprofitEnv.backboneCapabilities).toContain('list_crm_pledges');
    expect(nonprofitEnv.backboneCapabilities).toContain('get_constituent_rollups');
    expect(nonprofitEnv.backboneCapabilities).toContain('stage_crm_duplicate_merge');
    expect(nonprofitEnv.backboneCapabilities).not.toContain('list_corporate_employee_roster');

    const foundationEnv = buildViewerPrincipalEnvelope({
      principalKind: 'foundation',
      principalId: 'fp-1',
    });
    expect(foundationEnv.backboneCapabilities).toContain('list_foundation_rfp_submissions');
    expect(foundationEnv.backboneCapabilities).toContain('list_foundation_grant_awards');
    expect(foundationEnv.backboneCapabilities).toContain('list_foundation_grant_tranches');
    expect(foundationEnv.backboneCapabilities).toContain('list_foundation_advised_funds');
    expect(foundationEnv.backboneCapabilities).toContain('get_foundation_payout_pace');
    expect(foundationEnv.backboneCapabilities).toContain('stage_foundation_tranche_release');
    expect(foundationEnv.backboneCapabilities).not.toContain('stage_crm_duplicate_merge');

    const signals = envelopeToPhilSignals(foundationEnv);
    expect(Object.isFrozen(signals)).toBe(true);
    expect(signals.viewer_backbone_capabilities).toEqual(foundationEnv.backboneCapabilities);
  });

  it('exposes zero backbone capabilities to donor, beneficiary, and board hats', () => {
    for (const kind of ['donor', 'beneficiary', 'board'] as const) {
      expect(resolveBackboneCapabilitiesForHat(kind)).toEqual([]);
      const signals = envelopeToPhilSignals(buildViewerPrincipalEnvelope({ principalKind: kind }));
      expect(signals.viewer_backbone_capabilities).toEqual([]);
    }
  });

  it('prefers target nonprofit, defaults unknown values safely, and flattens frozen signals', () => {
    const env = buildViewerPrincipalEnvelope({
      principalKind: 'wizard',
      principalId: 'p-2',
      nonprofitId: 'np-own',
      targetNonprofitId: 'np-target',
      roleTier: 'superuser',
      activeRoom: 'nowhere',
    });
    expect(env.workspaceScopeId).toBe('np-target');
    expect(env.principalKind).toBe('nonprofit');
    expect(env.roleTier).toBe('observer');
    expect(env.activeRoom).toBe('home');

    const signals = envelopeToPhilSignals(buildViewerPrincipalEnvelope({ principalKind: 'board' }));
    expect(Object.isFrozen(signals)).toBe(true);
    expect(signals.viewer_principal_kind).toBe('board');
    expect('viewer_workspace_scope_id' in signals).toBe(false);
  });
});
