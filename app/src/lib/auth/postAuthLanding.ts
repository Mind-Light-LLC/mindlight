import { clearAllCachedNonprofitIds } from '@lib/nonprofitCache';
import { clearDemoWorkspace } from '@lib/demoWorkspace';
import { clearPendingClaim, hasPendingClaimStatus, readPendingClaim } from '@lib/claimFlow';
import { hasPendingClaimInStorage, resolveDashboardAccess } from '@lib/dashboardAccess';
import { dashboardPathFor } from '@lib/dashboardPathFor';

type MinimalUser = { id: string };

/**
 * A redirect target is only safe if it is a same-origin absolute path.
 * Rejects protocol-relative (`//evil.com`), backslash tricks (`/\evil.com`),
 * and any absolute/scheme URL (`https:`, `javascript:`). Mirrors the guard in
 * AuthOAuthCallback so the password/OTP path can't be turned into an open
 * redirect via `intendedDestination` or the `mindlight_auth_origin` value.
 */
export function isSafeInternalPath(path: string): boolean {
  return path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\');
}

/**
 * Where a signed-in user should go next, using the same policy as
 * DashboardRedirect and DashboardAccessRoute (single source of truth).
 * Nonprofit operators with a linked org get `/dashboard/{nonprofitId}` (fresh tenant shell).
 */
export function resolvePostAuthLandingPath(input: {
  user: MinimalUser | null | undefined;
  profile: Record<string, unknown> | null | undefined;
}): { path: string; reason: string } {
  if (!input.user?.id) {
    return { path: '/login', reason: 'missing_user' };
  }

  const access = resolveDashboardAccess({
    user: input.user,
    profile: input.profile ?? null,
    requestedNonprofitId: null,
    hasPendingClaim: hasPendingClaimInStorage(),
  });

  // Signing in is not the same act as asking for the dashboard.
  //
  // resolveDashboardAccess sends a workspace-less identity to /no-workspace,
  // which is right when someone clicked "My dashboard" and deserves to be told
  // why there isn't one. It is wrong here: a donor who just signed in asked to
  // be let in, not to read an explanation, so they land on their actual home.
  // Funder intent keeps its own home. Every other outcome (workspace dashboard,
  // pending claim, pending member, platform admin, access-retry) is unchanged.
  const accountIntent =
    input.profile && typeof input.profile['account_intent'] === 'string'
      ? input.profile['account_intent']
      : null;
  if (access.outcome === 'redirect' && access.reason === 'donor_without_workspace') {
    return accountIntent === 'funder'
      ? { path: '/funder', reason: 'funder_intent_home' }
      : { path: '/map', reason: 'donor_map_home' };
  }

  if (access.outcome === 'redirect' && access.redirectTo) {
    return { path: access.redirectTo, reason: access.reason };
  }

  if (access.outcome === 'allow' && access.canonicalNonprofitId) {
    return { path: dashboardPathFor(access.canonicalNonprofitId), reason: access.reason };
  }

  return { path: '/dashboard', reason: 'fallback_post_auth' };
}

/**
 * Public app after successful password auth (and MFA): intended route, return URL, or resolver.
 * Clears stale pending_claim / demo cache only when falling through to the resolver.
 */
export function resolvePublicLoginNavigationTarget(options: {
  intendedDestination: string | null | undefined;
  user: MinimalUser;
  profileAfterFetch: unknown;
}): string {
  const trimmed =
    typeof options.intendedDestination === 'string' ? options.intendedDestination.trim() : '';
  if (trimmed && isSafeInternalPath(trimmed)) {
    return trimmed;
  }

  let authOrigin: string | null = null;
  try {
    authOrigin = sessionStorage.getItem('mindlight_auth_origin');
    sessionStorage.removeItem('mindlight_auth_origin');
  } catch {
    /* ignore */
  }

  const pendingClaim = readPendingClaim();
  const storageSaysPending = Boolean(pendingClaim && hasPendingClaimStatus(pendingClaim));
  if (storageSaysPending) {
    clearPendingClaim();
  }

  if (
    authOrigin &&
    authOrigin !== '/login' &&
    authOrigin !== '/' &&
    isSafeInternalPath(authOrigin)
  ) {
    return authOrigin;
  }

  clearAllCachedNonprofitIds();
  clearDemoWorkspace();

  return resolvePostAuthLandingPath({
    user: options.user,
    profile: options.profileAfterFetch as Record<string, unknown> | null | undefined,
  }).path;
}
