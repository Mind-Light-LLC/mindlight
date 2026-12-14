import { describe, expect, it } from 'vitest';
import {
  DASHBOARD_STAKEHOLDER_KINDS,
  LEGACY_DASHBOARD_IDENTITY_TYPES,
  MULTI_STAKEHOLDER_ORCHESTRATION_FLAG,
  isDashboardEligibleStakeholder,
  isDashboardStakeholderKind,
  isLegacyDashboardIdentityType,
  normalizeScopeId,
  resolveWorkspaceScope,
} from './stakeholderScope';

describe('MULTI_STAKEHOLDER_ORCHESTRATION_FLAG', () => {
  it('names the dark flag recorded in D-2026-12-05a', () => {
    expect(MULTI_STAKEHOLDER_ORCHESTRATION_FLAG).toBe('multi_stakeholder_orchestration_v1');
  });
});

describe('normalizeScopeId', () => {
  it('trims real ids', () => {
    expect(normalizeScopeId('  np-1 ')).toBe('np-1');
  });

  it.each([null, undefined, '', '   ', 'null', 'undefined', 42, {}])(
    'collapses %p to null',
    (value) => {
      expect(normalizeScopeId(value)).toBeNull();
    },
  );
});

describe('resolveWorkspaceScope', () => {
  it('keeps legacy nonprofit scope for an ordinary nonprofit user', () => {
    expect(resolveWorkspaceScope({ nonprofitId: 'np-1' })).toEqual({
      workspaceScopeId: 'np-1',
      scopeKind: 'nonprofit',
      effectiveNonprofitId: 'np-1',
      canMountSceneOverlays: true,
    });
  });

  it('prefers the granted target nonprofit over the home nonprofit', () => {
    const scope = resolveWorkspaceScope({
      nonprofitId: 'np-home',
      activePrincipalId: 'pr-board',
      targetNonprofitId: 'np-granted',
    });
    expect(scope.workspaceScopeId).toBe('np-granted');
    expect(scope.effectiveNonprofitId).toBe('np-granted');
    expect(scope.scopeKind).toBe('nonprofit');
  });

  it('keeps the home nonprofit ahead of a principal hat with no target', () => {
    const scope = resolveWorkspaceScope({ nonprofitId: 'np-home', activePrincipalId: 'pr-1' });
    expect(scope.scopeKind).toBe('nonprofit');
    expect(scope.workspaceScopeId).toBe('np-home');
  });

  it('mounts overlays on principal scope when nonprofitId is null', () => {
    expect(
      resolveWorkspaceScope({
        nonprofitId: null,
        activePrincipalId: 'pr-foundation',
        targetNonprofitId: null,
      }),
    ).toEqual({
      workspaceScopeId: 'pr-foundation',
      scopeKind: 'principal',
      effectiveNonprofitId: null,
      canMountSceneOverlays: true,
    });
  });

  it('treats blank ids as missing rather than as a scope', () => {
    const scope = resolveWorkspaceScope({
      nonprofitId: '  ',
      targetNonprofitId: '',
      activePrincipalId: ' pr-2 ',
    });
    expect(scope.scopeKind).toBe('principal');
    expect(scope.workspaceScopeId).toBe('pr-2');
  });

  it.each([undefined, null, {}])('returns scope none for %p', (input) => {
    expect(resolveWorkspaceScope(input)).toEqual({
      workspaceScopeId: null,
      scopeKind: 'none',
      effectiveNonprofitId: null,
      canMountSceneOverlays: false,
    });
  });
});

describe('isDashboardEligibleStakeholder', () => {
  it.each(LEGACY_DASHBOARD_IDENTITY_TYPES)(
    'keeps legacy identity %s eligible with the flag off',
    (identityType) => {
      expect(
        isDashboardEligibleStakeholder({
          identityType,
          hasActivePrincipalMembership: false,
          multiStakeholderFlagEnabled: false,
        }),
      ).toBe(true);
    },
  );

  it.each(DASHBOARD_STAKEHOLDER_KINDS)(
    'keeps %s out with the flag off and no membership (legacy behavior)',
    (identityType) => {
      expect(
        isDashboardEligibleStakeholder({
          identityType,
          hasActivePrincipalMembership: false,
          multiStakeholderFlagEnabled: false,
        }),
      ).toBe(false);
    },
  );

  it.each(DASHBOARD_STAKEHOLDER_KINDS)('lets %s in when the flag is on', (identityType) => {
    expect(
      isDashboardEligibleStakeholder({ identityType, multiStakeholderFlagEnabled: true }),
    ).toBe(true);
  });

  it.each(DASHBOARD_STAKEHOLDER_KINDS)(
    'lets %s in with an active principal membership',
    (identityType) => {
      expect(
        isDashboardEligibleStakeholder({ identityType, hasActivePrincipalMembership: true }),
      ).toBe(true);
    },
  );

  it.each(['pending_member', 'nonprofit', 'stranger', '', null, undefined])(
    'never admits non-stakeholder identity %p, even with the flag on',
    (identityType) => {
      expect(
        isDashboardEligibleStakeholder({
          identityType,
          hasActivePrincipalMembership: true,
          multiStakeholderFlagEnabled: true,
        }),
      ).toBe(false);
    },
  );

  it('handles a missing input object', () => {
    expect(isDashboardEligibleStakeholder(null)).toBe(false);
    expect(isDashboardEligibleStakeholder(undefined)).toBe(false);
  });
});

describe('kind guards', () => {
  it('recognizes stakeholder and legacy kinds', () => {
    expect(isDashboardStakeholderKind('corporate')).toBe(true);
    expect(isDashboardStakeholderKind('nonprofit_admin')).toBe(false);
    expect(isLegacyDashboardIdentityType('volunteer')).toBe(true);
    expect(isLegacyDashboardIdentityType('donor')).toBe(false);
  });
});
