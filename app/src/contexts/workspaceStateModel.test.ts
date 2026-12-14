import { describe, expect, it, vi } from 'vitest';
import { INERT_STAKEHOLDER_PRINCIPAL } from './StakeholderPrincipalContext';
import { computeWorkspaceState } from './workspaceStateModel';

describe('workspaceStateModel', () => {
  it('resolves null-nonprofitId stakeholder principal scope and overlay eligibility cleanly', () => {
    const activePrincipal = {
      id: 'prin-found-1',
      principalKind: 'foundation' as const,
      displayName: 'Bay Area Civic Foundation',
      slug: 'bay-area',
      linkedNonprofitId: null,
      ein: null,
      domain: null,
      metadata: {},
      createdBy: 'u-1',
      createdAt: '',
      updatedAt: '',
    };
    const state = computeWorkspaceState({
      user: { id: 'u-1', email: 'po@mindlight.studio' },
      profile: { id: 'u-1', user_type: 'donor' },
      nonprofit: null,
      team: [],
      activeNonprofitId: '',
      realNonprofitId: null,
      orgFeatureFlags: {
        flags: new Map(),
        isLoading: false,
        isEnabled: () => false,
        refetch: vi.fn(),
      } as unknown as Parameters<typeof computeWorkspaceState>[0]['orgFeatureFlags'],
      internalPreview: {
        isInternalMindlightUser: false,
        internalPreviewOverrides: {},
        setInternalFlagPreview: vi.fn(),
        clearInternalFlagPreviews: vi.fn(),
      },
      flagEnabledWithoutPrincipal: false,
      stakeholder: {
        ...INERT_STAKEHOLDER_PRINCIPAL,
        activePrincipal,
        principalKind: 'foundation',
        activeMembership: {
          id: 'm-1',
          principalId: 'prin-found-1',
          userId: 'u-1',
          roleTier: 'owner',
          title: null,
          isDefault: true,
          status: 'active',
          createdAt: '',
          principal: activePrincipal,
        },
        workspaceScopeId: 'prin-found-1',
      },
      isProd: true,
    });

    expect(state.isDashboardEligible).toBe(true);
    expect(state.workspaceScopeId).toBe('prin-found-1');
    expect(state.canMountSceneOverlays).toBe(true);
    expect(state.multiStakeholderEnabled).toBe(true);
  });
});
