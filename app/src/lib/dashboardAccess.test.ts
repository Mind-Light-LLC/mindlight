import { describe, expect, it } from 'vitest';
import { listWorkspaceMembershipIds, resolveDashboardAccess } from './dashboardAccess';
import { buildClaimPath } from '@lib/claimFlow';

const baseUser = { id: 'user-1' };

describe('resolveDashboardAccess', () => {
  it('redirects unauthenticated users to login', () => {
    const result = resolveDashboardAccess({
      user: null,
      profile: null,
      requestedNonprofitId: 'np-1',
    });

    expect(result).toMatchObject({
      outcome: 'redirect',
      redirectTo: '/login',
      reason: 'missing_user',
    });
  });

  it('routes a failed workspace-access lookup to the retry surface, not the dead-end help page', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      // A valid admin whose membership snapshot failed to load: no workspaceAccess,
      // but the lookup-failure flag is set. Must NOT be treated as a donor/no-match.
      profile: {
        id: 'user-1',
        user_type: 'donor',
        nonprofit_id: null,
        workspaceAccess: null,
        workspaceAccessLookupFailed: true,
      },
      requestedNonprofitId: 'np-1',
    });

    expect(result).toMatchObject({
      outcome: 'redirect',
      redirectTo: '/access-retry',
      reason: 'workspace_access_lookup_failed',
    });
  });

  it('ignores a stale lookup-failure flag once workspaceAccess loads successfully', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: {
        id: 'user-1',
        user_type: 'donor',
        nonprofit_id: null,
        workspaceAccessLookupFailed: true,
        workspaceAccess: {
          accessState: 'active_admin',
          identityType: 'nonprofit_admin',
          nonprofitId: 'np-55',
        },
      },
      requestedNonprofitId: 'np-55',
    });

    expect(result).toMatchObject({
      outcome: 'allow',
      canonicalNonprofitId: 'np-55',
    });
  });

  // Was '/map'. A silent bounce never said where the dashboard went, and the
  // workspace is a nonprofit product, so the honest answer is a screen that
  // says so. Sign-in still lands a donor on the map: see postAuthLanding.
  it('tells a donor asking for the dashboard that they have no workspace', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: { id: 'user-1', user_type: 'donor', nonprofit_id: null },
      requestedNonprofitId: 'np-1',
    });

    expect(result).toMatchObject({
      outcome: 'redirect',
      redirectTo: '/no-workspace',
      reason: 'donor_without_workspace',
      canonicalNonprofitId: null,
    });
  });

  it('never sends a workspace-less identity through the retry loop', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: { id: 'user-1', user_type: 'donor', nonprofit_id: null },
      requestedNonprofitId: null,
    });

    expect(result.redirectTo).not.toBe('/access-retry');
    expect(result.redirectTo).toBe('/no-workspace');
  });

  it('redirects donor users with pending claims to the claim status page', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: { id: 'user-1', user_type: 'donor', nonprofit_id: null },
      requestedNonprofitId: 'np-1',
      hasPendingClaim: true,
    });

    expect(result).toMatchObject({
      outcome: 'redirect',
      redirectTo: buildClaimPath({ status: 'pending' }),
      reason: 'donor_pending_claim',
    });
  });

  it('redirects nonprofit operators without a requested org to their canonical dashboard', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: { id: 'user-1', user_type: 'nonprofit_admin', nonprofit_id: 'np-1' },
      requestedNonprofitId: null,
    });

    expect(result).toMatchObject({
      outcome: 'redirect',
      redirectTo: '/dashboard/np-1',
      reason: 'redirect_to_canonical_dashboard',
      canonicalNonprofitId: 'np-1',
    });
  });

  it('allows nonprofit admins to access their canonical org dashboard', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: { id: 'user-1', user_type: 'nonprofit_admin', nonprofit_id: 'np-1' },
      requestedNonprofitId: 'np-1',
    });

    expect(result).toMatchObject({
      outcome: 'allow',
      canonicalNonprofitId: 'np-1',
      identityType: 'nonprofit_admin',
    });
  });

  it('redirects nonprofit admins away from mismatched org routes', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: { id: 'user-1', user_type: 'nonprofit_admin', nonprofit_id: 'np-1' },
      requestedNonprofitId: 'np-2',
    });

    expect(result).toMatchObject({
      outcome: 'redirect',
      redirectTo: '/dashboard/np-1',
      reason: 'mismatched_nonprofit_route',
    });
  });

  it('allows volunteers to access their canonical org dashboard', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: { id: 'user-1', user_type: 'volunteer', nonprofit_id: 'np-1' },
      requestedNonprofitId: 'np-1',
    });

    expect(result).toMatchObject({
      outcome: 'allow',
      canonicalNonprofitId: 'np-1',
      identityType: 'volunteer',
    });
  });

  it('allows platform admins to access any explicit dashboard route', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: { id: 'user-1', user_type: 'platform_admin', nonprofit_id: null },
      requestedNonprofitId: 'np-2',
    });

    expect(result).toMatchObject({
      outcome: 'allow',
      canonicalNonprofitId: 'np-2',
      reason: 'platform_admin_explicit_dashboard',
    });
  });

  it('routes a platform admin with a profile workspace link straight to that dashboard, even when the access snapshot nulls the org', () => {
    // Dishant's exact shape: nonprofit-api short-circuits role='admin' to a
    // nulled platform_admin snapshot, but profiles.nonprofit_id carries the
    // real membership. The profile link must win, not the nulled snapshot.
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: {
        id: 'user-1',
        user_type: 'platform_admin',
        nonprofit_id: 'mind-light-test-nonprofit',
        workspaceAccess: {
          accessState: 'platform_admin',
          identityType: 'platform_admin',
          nonprofitId: null,
        },
      },
      requestedNonprofitId: null,
    });

    expect(result).toMatchObject({
      outcome: 'redirect',
      redirectTo: '/dashboard/mind-light-test-nonprofit',
      reason: 'platform_admin_default_dashboard',
    });
  });

  it('never routes platform admins into the admin console; missing workspace goes to access-retry', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: { id: 'user-1', user_type: 'platform_admin', nonprofit_id: null },
      requestedNonprofitId: null,
    });

    expect(result).toMatchObject({
      outcome: 'redirect',
      redirectTo: '/access-retry',
      reason: 'platform_admin_without_nonprofit',
    });
  });

  it('routes a platform admin to the workspace the edge snapshot resolved, not a console', () => {
    // Regression: profiles.nonprofit_id is null but the user holds an active
    // nonprofit_team row. The snapshot now carries that membership, so the
    // platform admin lands on their dashboard instead of being bounced.
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: {
        id: 'user-1',
        user_type: 'platform_admin',
        nonprofit_id: null,
        workspaceAccess: {
          accessState: 'platform_admin',
          identityType: 'platform_admin',
          nonprofitId: 'mind-light-test-nonprofit',
        },
      },
      requestedNonprofitId: null,
    });

    expect(result).toMatchObject({
      outcome: 'redirect',
      redirectTo: '/dashboard/mind-light-test-nonprofit',
      reason: 'platform_admin_default_dashboard',
    });
  });

  it('redirects broken nonprofit identities without nonprofit_id to the map', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: { id: 'user-1', user_type: 'nonprofit_admin', nonprofit_id: null },
      requestedNonprofitId: 'np-1',
    });

    expect(result).toMatchObject({
      outcome: 'redirect',
      redirectTo: '/access-retry',
      reason: 'missing_nonprofit_identity',
    });
  });

  it('falls back to profile nonprofit_id when workspace access lookup fails for an operator', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: {
        id: 'user-1',
        user_type: 'nonprofit_admin',
        nonprofit_id: 'np-1',
        workspaceAccessLookupFailed: true,
      },
      requestedNonprofitId: null,
    });

    expect(result).toMatchObject({
      outcome: 'redirect',
      redirectTo: '/dashboard/np-1',
      reason: 'profile_fallback_after_lookup_failed',
    });
  });

  describe('platform_admin fallback when workspace access lookup fails', () => {
    it('allows an explicit requested dashboard route', () => {
      const result = resolveDashboardAccess({
        user: baseUser,
        profile: {
          id: 'user-1',
          user_type: 'platform_admin',
          nonprofit_id: null,
          workspaceAccess: null,
          workspaceAccessLookupFailed: true,
        },
        requestedNonprofitId: 'np-explicit',
      });

      expect(result).toMatchObject({
        outcome: 'allow',
        redirectTo: null,
        canonicalNonprofitId: 'np-explicit',
        reason: 'platform_admin_fallback_explicit_dashboard',
      });
    });

    it('redirects to remembered lastActiveNonprofitId when no explicit org is requested', () => {
      const result = resolveDashboardAccess({
        user: baseUser,
        profile: {
          id: 'user-1',
          user_type: 'platform_admin',
          nonprofit_id: 'np-profile',
          workspaceAccess: null,
          workspaceAccessLookupFailed: true,
        },
        requestedNonprofitId: null,
        lastActiveNonprofitId: 'np-remembered',
      });

      expect(result).toMatchObject({
        outcome: 'redirect',
        redirectTo: '/dashboard/np-remembered',
        canonicalNonprofitId: 'np-remembered',
        reason: 'platform_admin_fallback_after_lookup_failed',
      });
    });

    it('redirects to profile.nonprofit_id when lastActiveNonprofitId is absent', () => {
      const result = resolveDashboardAccess({
        user: baseUser,
        profile: {
          id: 'user-1',
          user_type: 'platform_admin',
          nonprofit_id: 'np-profile',
          workspaceAccess: null,
          workspaceAccessLookupFailed: true,
        },
        requestedNonprofitId: null,
        lastActiveNonprofitId: null,
      });

      expect(result).toMatchObject({
        outcome: 'redirect',
        redirectTo: '/dashboard/np-profile',
        canonicalNonprofitId: 'np-profile',
        reason: 'platform_admin_fallback_after_lookup_failed',
      });
    });

    it('still routes to /access-retry when neither explicit id, sticky id, nor profile org exists', () => {
      const result = resolveDashboardAccess({
        user: baseUser,
        profile: {
          id: 'user-1',
          user_type: 'platform_admin',
          nonprofit_id: null,
          workspaceAccess: null,
          workspaceAccessLookupFailed: true,
        },
        requestedNonprofitId: null,
        lastActiveNonprofitId: null,
      });

      expect(result).toMatchObject({
        outcome: 'redirect',
        redirectTo: '/access-retry',
        canonicalNonprofitId: null,
        reason: 'workspace_access_lookup_failed',
      });
    });
  });

  it('redirects pending members to the access-pending screen', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: {
        id: 'user-1',
        user_type: 'donor',
        nonprofit_id: null,
        workspaceAccess: {
          accessState: 'pending_member',
          identityType: 'pending_member',
          pendingNonprofitId: 'np-77',
        },
      },
      requestedNonprofitId: null,
    });

    expect(result).toMatchObject({
      outcome: 'redirect',
      redirectTo: '/access-pending?nonprofitId=np-77',
      reason: 'pending_member_access',
    });
  });

  it('allows active members based on workspaceAccess even when profile cache lags', () => {
    const result = resolveDashboardAccess({
      user: baseUser,
      profile: {
        id: 'user-1',
        user_type: 'donor',
        nonprofit_id: null,
        workspaceAccess: {
          accessState: 'active_member',
          identityType: 'nonprofit_admin',
          nonprofitId: 'np-55',
        },
      },
      requestedNonprofitId: 'np-55',
    });

    expect(result).toMatchObject({
      outcome: 'allow',
      canonicalNonprofitId: 'np-55',
      reason: 'active_member',
    });
  });

  // ── One identity, two nonprofits ────────────────────────────────────────
  // Observed live: a founder who is an admin on Stars accepted an invitation to
  // All Peoples. The membership row was written, but every route resolved back
  // to Stars, so the second workspace could not be opened at all.
  describe('multi-workspace identities', () => {
    const twoOrgProfile = {
      id: 'user-1',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'np-stars',
      workspaceAccess: {
        accessState: 'active_admin',
        identityType: 'nonprofit_admin',
        nonprofitId: 'np-stars',
        memberships: [
          { nonprofitId: 'np-stars', nonprofitName: 'Stars', role: 'admin' },
          { nonprofitId: 'np-peoples', nonprofitName: 'All Peoples', role: 'admin' },
        ],
      },
    };

    it('allows the second workspace instead of pinning to the first', () => {
      const result = resolveDashboardAccess({
        user: baseUser,
        profile: twoOrgProfile,
        requestedNonprofitId: 'np-peoples',
      });

      expect(result).toMatchObject({
        outcome: 'allow',
        canonicalNonprofitId: 'np-peoples',
        reason: 'active_membership_route',
      });
    });

    it('still allows the first workspace', () => {
      expect(
        resolveDashboardAccess({
          user: baseUser,
          profile: twoOrgProfile,
          requestedNonprofitId: 'np-stars',
        }),
      ).toMatchObject({ outcome: 'allow', canonicalNonprofitId: 'np-stars' });
    });

    it('still refuses an org the user does not belong to', () => {
      expect(
        resolveDashboardAccess({
          user: baseUser,
          profile: twoOrgProfile,
          requestedNonprofitId: 'np-stranger',
        }),
      ).toMatchObject({
        outcome: 'redirect',
        redirectTo: '/dashboard/np-stars',
        reason: 'mismatched_workspace_access_route',
      });
    });

    it('sends a bare /dashboard to the workspace last opened on purpose', () => {
      expect(
        resolveDashboardAccess({
          user: baseUser,
          profile: twoOrgProfile,
          requestedNonprofitId: null,
          lastActiveNonprofitId: 'np-peoples',
        }),
      ).toMatchObject({
        outcome: 'redirect',
        redirectTo: '/dashboard/np-peoples',
      });
    });

    it('ignores a remembered workspace the user no longer belongs to', () => {
      expect(
        resolveDashboardAccess({
          user: baseUser,
          profile: twoOrgProfile,
          requestedNonprofitId: null,
          lastActiveNonprofitId: 'np-removed',
        }),
      ).toMatchObject({
        outcome: 'redirect',
        redirectTo: '/dashboard/np-stars',
      });
    });

    it('reads membership ids, and returns none for a snapshot without them', () => {
      expect(listWorkspaceMembershipIds(twoOrgProfile)).toEqual(['np-stars', 'np-peoples']);
      expect(listWorkspaceMembershipIds({ workspaceAccess: { nonprofitId: 'np-stars' } })).toEqual(
        [],
      );
      expect(listWorkspaceMembershipIds(null)).toEqual([]);
    });
  });
});
