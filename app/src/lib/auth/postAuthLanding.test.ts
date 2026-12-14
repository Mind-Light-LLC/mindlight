import { describe, expect, it, beforeEach } from 'vitest';
import {
  isSafeInternalPath,
  resolvePostAuthLandingPath,
  resolvePublicLoginNavigationTarget,
} from './postAuthLanding';

const user = { id: 'user-1' };

const funderProfile = {
  id: 'user-1',
  user_type: 'donor',
  nonprofit_id: null,
  account_intent: 'funder',
};

const stashPendingClaim = () => {
  localStorage.setItem(
    'pending_claim',
    JSON.stringify({ timestamp: new Date().toISOString(), status: 'pending' }),
  );
};

describe('resolvePostAuthLandingPath', () => {
  beforeEach(() => {
    localStorage.removeItem('pending_claim');
  });

  it('sends nonprofit_admin with nonprofit_id to their tenant dashboard', () => {
    const { path, reason } = resolvePostAuthLandingPath({
      user,
      profile: { id: 'user-1', user_type: 'nonprofit_admin', nonprofit_id: 'np-abc' },
    });
    expect(path).toBe('/dashboard/np-abc');
    expect(reason).toBe('redirect_to_canonical_dashboard');
  });

  it('sends donor to the discovery map', () => {
    const { path, reason } = resolvePostAuthLandingPath({
      user,
      profile: { id: 'user-1', user_type: 'donor', nonprofit_id: null },
    });
    expect(path).toBe('/map');
    expect(reason).toBe('donor_map_home');
  });

  it('sends pending members to access-pending', () => {
    const { path, reason } = resolvePostAuthLandingPath({
      user,
      profile: {
        id: 'user-1',
        user_type: 'donor',
        nonprofit_id: null,
        workspaceAccess: {
          accessState: 'pending_member',
          identityType: 'pending_member',
          pendingNonprofitId: 'np-pending',
        },
      },
    });
    expect(path).toBe('/access-pending?nonprofitId=np-pending');
    expect(reason).toBe('pending_member_access');
  });

  it('sends funder intent with no workspace to the funder landing', () => {
    const { path, reason } = resolvePostAuthLandingPath({ user, profile: funderProfile });
    expect(path).toBe('/funder');
    expect(reason).toBe('funder_intent_home');
  });

  it('lets an active workspace win over funder intent', () => {
    const { path, reason } = resolvePostAuthLandingPath({
      user,
      profile: {
        ...funderProfile,
        workspaceAccess: { accessState: 'active_member', nonprofitId: 'np-ws' },
      },
    });
    expect(path).toBe('/dashboard/np-ws');
    expect(reason).toBe('redirect_to_workspace_access_dashboard');
  });

  it('lets a pending claim win over funder intent (claim recovery precedence intact)', () => {
    stashPendingClaim();
    const { path, reason } = resolvePostAuthLandingPath({ user, profile: funderProfile });
    expect(path).toBe('/onboarding?onboarding_status=pending');
    expect(reason).toBe('donor_pending_claim');
  });

  it.each([['donor'], [null]])(
    'keeps the donor map home when account_intent is %s',
    (accountIntent) => {
      const { path, reason } = resolvePostAuthLandingPath({
        user,
        profile: { ...funderProfile, account_intent: accountIntent },
      });
      expect(path).toBe('/map');
      expect(reason).toBe('donor_map_home');
    },
  );
});

describe('resolvePublicLoginNavigationTarget', () => {
  beforeEach(() => {
    localStorage.removeItem('pending_claim');
    sessionStorage.removeItem('mindlight_auth_origin');
  });

  it('prefers intended destination when set', () => {
    expect(
      resolvePublicLoginNavigationTarget({
        intendedDestination: '/pricing',
        user,
        profileAfterFetch: { user_type: 'donor' },
      }),
    ).toBe('/pricing');
  });

  it('falls through to resolver when no intended or origin', () => {
    expect(
      resolvePublicLoginNavigationTarget({
        intendedDestination: null,
        user,
        profileAfterFetch: { user_type: 'nonprofit_admin', nonprofit_id: 'np-x' },
      }),
    ).toBe('/dashboard/np-x');
  });

  // SECURITY (open-redirect): off-site / protocol-relative / backslash targets
  // must never be returned as the navigation destination.
  it.each([
    '//evil.com',
    'https://evil.com',
    'http://evil.com',
    '/\\evil.com',
    'javascript:alert(1)',
  ])('rejects unsafe intendedDestination %s and falls through to resolver', (unsafe) => {
    expect(
      resolvePublicLoginNavigationTarget({
        intendedDestination: unsafe,
        user,
        profileAfterFetch: { user_type: 'nonprofit_admin', nonprofit_id: 'np-x' },
      }),
    ).toBe('/dashboard/np-x');
  });

  it('rejects an unsafe mindlight_auth_origin and falls through to resolver', () => {
    sessionStorage.setItem('mindlight_auth_origin', '//evil.com');
    expect(
      resolvePublicLoginNavigationTarget({
        intendedDestination: null,
        user,
        profileAfterFetch: { user_type: 'nonprofit_admin', nonprofit_id: 'np-x' },
      }),
    ).toBe('/dashboard/np-x');
  });

  it('resolves funder intent to /funder when no intended destination or origin is set', () => {
    expect(
      resolvePublicLoginNavigationTarget({
        intendedDestination: null,
        user,
        profileAfterFetch: funderProfile,
      }),
    ).toBe('/funder');
  });

  it('lets a safe intendedDestination beat the funder landing', () => {
    expect(
      resolvePublicLoginNavigationTarget({
        intendedDestination: '/pricing',
        user,
        profileAfterFetch: funderProfile,
      }),
    ).toBe('/pricing');
  });

  it('lets a safe mindlight_auth_origin beat the funder landing', () => {
    sessionStorage.setItem('mindlight_auth_origin', '/organizations/apcc');
    expect(
      resolvePublicLoginNavigationTarget({
        intendedDestination: null,
        user,
        profileAfterFetch: funderProfile,
      }),
    ).toBe('/organizations/apcc');
  });

  // SECURITY (open-redirect): the guard must stay intact when the resolver's
  // new funder outcome is the fall-through destination.
  it.each([
    '//evil.com',
    'https://evil.com',
    'http://evil.com',
    '/\\evil.com',
    'javascript:alert(1)',
  ])(
    'rejects unsafe intendedDestination %s for a funder and falls through to /funder',
    (unsafe) => {
      expect(
        resolvePublicLoginNavigationTarget({
          intendedDestination: unsafe,
          user,
          profileAfterFetch: funderProfile,
        }),
      ).toBe('/funder');
    },
  );

  it('rejects an unsafe mindlight_auth_origin for a funder and falls through to /funder', () => {
    sessionStorage.setItem('mindlight_auth_origin', '/\\evil.com');
    expect(
      resolvePublicLoginNavigationTarget({
        intendedDestination: null,
        user,
        profileAfterFetch: funderProfile,
      }),
    ).toBe('/funder');
  });
});

/**
 * The open-redirect guard for every OAuth return path. Four callback pages
 * route a user to an attacker-influenceable value through this predicate
 * (AuthOAuthCallback's `?next=`, plus the Provider/QuickBooks/HubSpot
 * `returnUrl`), and until now it had no direct test of its own.
 */
describe('isSafeInternalPath', () => {
  it('accepts ordinary same-origin absolute paths', () => {
    for (const path of ['/', '/map', '/dashboard/np-1', '/settings?tab=billing', '/a#frag']) {
      expect(isSafeInternalPath(path), `rejected safe path ${path}`).toBe(true);
    }
  });

  it('rejects protocol-relative URLs that would leave the origin', () => {
    for (const path of ['//evil.example', '//evil.example/login', '///evil.example']) {
      expect(isSafeInternalPath(path), `accepted protocol-relative ${path}`).toBe(false);
    }
  });

  it('rejects the backslash variant browsers may normalize to protocol-relative', () => {
    // This is the case AuthOAuthCallback's old inline copy missed.
    expect(isSafeInternalPath('/\\evil.example')).toBe(false);
    expect(isSafeInternalPath('/\\/evil.example')).toBe(false);
  });

  it('rejects absolute URLs with a scheme, including the brand domain itself', () => {
    for (const path of [
      'https://evil.example',
      'http://evil.example',
      'https://mindlight.studio/map',
      'ftp://evil.example',
    ]) {
      expect(isSafeInternalPath(path), `accepted absolute ${path}`).toBe(false);
    }
  });

  it('rejects script and data URLs', () => {
    for (const path of ['javascript:alert(1)', 'data:text/html,<script>1</script>', 'vbscript:x']) {
      expect(isSafeInternalPath(path), `accepted ${path}`).toBe(false);
    }
  });

  it('rejects relative paths that do not start at the root', () => {
    for (const path of ['map', '../admin', './x', '']) {
      expect(isSafeInternalPath(path), `accepted non-rooted ${path}`).toBe(false);
    }
  });

  it('rejects a leading-whitespace attempt to smuggle a scheme past the check', () => {
    expect(isSafeInternalPath(' https://evil.example')).toBe(false);
    expect(isSafeInternalPath('\thttps://evil.example')).toBe(false);
  });
});
