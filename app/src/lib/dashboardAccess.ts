import { buildClaimPath, hasPendingClaimStatus } from '@lib/claimFlow';
import { dashboardPathFor } from '@lib/dashboardPathFor';

const DASHBOARD_OPERATOR_TYPES = new Set(['nonprofit_admin', 'volunteer']);
const DASHBOARD_ELIGIBLE_TYPES = new Set(['nonprofit_admin', 'volunteer', 'platform_admin']);

export function isDashboardEligibleIdentityType(identityType) {
  return DASHBOARD_ELIGIBLE_TYPES.has(identityType);
}

/**
 * Pending claims are a UX recovery path only.
 * They never grant dashboard access on their own.
 */
export function hasPendingClaimInStorage() {
  try {
    const stored = localStorage.getItem('pending_claim');
    if (!stored) return false;

    const claim = JSON.parse(stored);
    const submittedAt = new Date(claim.timestamp);
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    return submittedAt > ninetyDaysAgo && hasPendingClaimStatus(claim);
  } catch {
    return false;
  }
}

/**
 * Every nonprofit id this identity actively belongs to, from the edge
 * workspace-access snapshot. Empty for identities with no memberships, and for
 * any client whose snapshot predates the multi-membership field.
 */
export function listWorkspaceMembershipIds(profile) {
  const raw = profile?.workspaceAccess?.memberships;
  if (!Array.isArray(raw)) return [];
  const ids = [];
  for (const entry of raw) {
    const id = typeof entry?.nonprofitId === 'string' ? entry.nonprofitId.trim() : '';
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/**
 * Dashboard authorization is identity-driven.
 *
 * Canonical authz inputs:
 * - profile.id
 * - profile.user_type
 * - profile.nonprofit_id
 * - profile.workspaceAccess.memberships (every active membership)
 *
 * Donor-linked records such as donations.donor_id, donations.profile_id, and
 * donor_profiles.user_id are observational data only. They must never grant
 * dashboard access or affect routing.
 *
 * ## One identity, several workspaces
 *
 * This used to collapse membership to ONE canonical nonprofit and bounce every
 * other org id back to it. That is correct for the common case and wrong for
 * everyone who serves more than one nonprofit: a consultant, a fractional CFO,
 * a board member, an agency, or a founder who is also a design partner's admin.
 * Such a user could accept an invitation to org B, have it succeed, and still
 * be redirected into org A on every single route, with no way to reach B.
 *
 * So a requested org that appears in the membership list is ALLOWED, and the
 * canonical id is only a default: where a bare `/dashboard` lands. The default
 * prefers `lastActiveNonprofitId` when the user still belongs to it, so a
 * deliberate switch survives a reload.
 */
export function resolveDashboardAccess({
  user,
  profile,
  requestedNonprofitId = null,
  hasPendingClaim = false,
  lastActiveNonprofitId = null,
}) {
  if (!user) {
    return {
      outcome: 'redirect',
      redirectTo: '/login',
      reason: 'missing_user',
      identityType: null,
      canonicalNonprofitId: null,
    };
  }

  const workspaceAccess = profile?.workspaceAccess || null;
  const identityType =
    workspaceAccess?.identityType ||
    profile?.user_type ||
    (workspaceAccess?.accessState === 'pending_member' ? 'pending_member' : 'donor');
  // A platform admin can also hold a real membership. The edge snapshot now
  // resolves it, so trust workspaceAccess.nonprofitId here too; profiles.nonprofit_id
  // stays as the fallback, never as the only source of truth.
  const snapshotNonprofitId =
    workspaceAccess?.accessState === 'active_admin' ||
    workspaceAccess?.accessState === 'active_member' ||
    workspaceAccess?.accessState === 'platform_admin'
      ? workspaceAccess?.nonprofitId || profile?.nonprofit_id || null
      : profile?.nonprofit_id || null;
  const membershipIds = listWorkspaceMembershipIds(profile);
  const isMemberOf = (nonprofitId) => Boolean(nonprofitId) && membershipIds.includes(nonprofitId);
  // The last workspace the user deliberately opened wins the default slot, so
  // switching is sticky. It only counts while the membership is still active.
  const canonicalNonprofitId = isMemberOf(lastActiveNonprofitId)
    ? lastActiveNonprofitId
    : snapshotNonprofitId;
  const normalizedRequestedId = requestedNonprofitId || null;

  const redirect = (redirectTo, reason, effectiveNonprofitId = canonicalNonprofitId) => ({
    outcome: 'redirect',
    redirectTo,
    reason,
    identityType,
    canonicalNonprofitId: effectiveNonprofitId,
  });

  const allow = (effectiveNonprofitId = canonicalNonprofitId, reason = 'allowed') => ({
    outcome: 'allow',
    redirectTo: null,
    reason,
    identityType,
    canonicalNonprofitId: effectiveNonprofitId,
  });

  if (!profile) {
    return hasPendingClaim
      ? redirect(buildClaimPath({ status: 'pending' }), 'missing_profile_pending_claim', null)
      : redirect('/access-retry', 'missing_profile', null);
  }

  // A failed workspace-access lookup is NOT a verdict of "no nonprofit".
  // When the profile row still links an operator to a workspace, trust that
  // fallback so a transient edge/DB blip cannot dead-end a valid admin.
  if (profile.workspaceAccessLookupFailed && !workspaceAccess) {
    const fallbackNonprofitId =
      typeof profile.nonprofit_id === 'string' && profile.nonprofit_id
        ? profile.nonprofit_id
        : null;
    const fallbackIdentityType =
      typeof profile.user_type === 'string' ? profile.user_type : identityType;

    if (fallbackNonprofitId && DASHBOARD_OPERATOR_TYPES.has(fallbackIdentityType)) {
      if (!normalizedRequestedId) {
        return redirect(
          dashboardPathFor(fallbackNonprofitId),
          'profile_fallback_after_lookup_failed',
        );
      }
      if (normalizedRequestedId !== fallbackNonprofitId) {
        return redirect(dashboardPathFor(fallbackNonprofitId), 'profile_fallback_mismatched_route');
      }
      return allow(fallbackNonprofitId, 'profile_fallback_after_lookup_failed');
    }

    if (fallbackIdentityType === 'platform_admin') {
      const explicitRequestedId =
        typeof normalizedRequestedId === 'string' && normalizedRequestedId.trim()
          ? normalizedRequestedId.trim()
          : null;
      if (explicitRequestedId) {
        return allow(explicitRequestedId, 'platform_admin_fallback_explicit_dashboard');
      }
      const stickyId =
        typeof lastActiveNonprofitId === 'string' && lastActiveNonprofitId.trim()
          ? lastActiveNonprofitId.trim()
          : null;
      const targetId = stickyId || fallbackNonprofitId;
      if (targetId) {
        return redirect(
          dashboardPathFor(targetId),
          'platform_admin_fallback_after_lookup_failed',
          targetId,
        );
      }
    }

    return redirect('/access-retry', 'workspace_access_lookup_failed', null);
  }

  if (workspaceAccess?.accessState === 'pending_member') {
    const pendingNonprofitId =
      workspaceAccess.pendingNonprofitId || workspaceAccess.nonprofitId || null;
    return redirect(
      pendingNonprofitId
        ? `/access-pending?nonprofitId=${encodeURIComponent(pendingNonprofitId)}`
        : '/access-pending',
      'pending_member_access',
      null,
    );
  }

  if (
    workspaceAccess?.accessState === 'active_admin' ||
    workspaceAccess?.accessState === 'active_member'
  ) {
    if (!canonicalNonprofitId) {
      return redirect('/access-retry', 'missing_workspace_access_nonprofit', null);
    }

    if (!normalizedRequestedId) {
      return redirect(
        dashboardPathFor(canonicalNonprofitId),
        'redirect_to_workspace_access_dashboard',
      );
    }

    // A second workspace the user actually belongs to is not a mismatch.
    if (isMemberOf(normalizedRequestedId)) {
      return allow(normalizedRequestedId, 'active_membership_route');
    }

    if (normalizedRequestedId !== canonicalNonprofitId) {
      return redirect(dashboardPathFor(canonicalNonprofitId), 'mismatched_workspace_access_route');
    }

    return allow(canonicalNonprofitId, workspaceAccess.accessState);
  }

  // A donor or funder asking for the dashboard gets told, immediately, that this
  // account is not a workspace account. It used to bounce silently to /map, which
  // never explains where the dashboard went. The other half of the old behavior
  // was worse: a donor whose identity could not be classified fell through to
  // /access-retry, which spends about four seconds retrying and then blames a
  // "temporary connection issue" for a state that is permanent and correct.
  //
  // This is a routing change only. No identity gains access it did not have, and
  // RLS is still the only thing standing between a caller and another org's data.
  // The lookup-failure branch above is deliberately left alone: a stale
  // profiles.user_type of 'donor' must never be enough to tell a real admin they
  // have no workspace.
  if (identityType === 'donor') {
    return hasPendingClaim
      ? redirect(buildClaimPath({ status: 'pending' }), 'donor_pending_claim', null)
      : redirect('/no-workspace', 'donor_without_workspace', null);
  }

  if (DASHBOARD_OPERATOR_TYPES.has(identityType)) {
    if (!canonicalNonprofitId) {
      return hasPendingClaim
        ? redirect(buildClaimPath({ status: 'pending' }), 'operator_pending_claim', null)
        : redirect('/access-retry', 'missing_nonprofit_identity', null);
    }

    if (!normalizedRequestedId) {
      return redirect(dashboardPathFor(canonicalNonprofitId), 'redirect_to_canonical_dashboard');
    }

    if (isMemberOf(normalizedRequestedId)) {
      return allow(normalizedRequestedId, 'active_membership_route');
    }

    if (normalizedRequestedId !== canonicalNonprofitId) {
      return redirect(dashboardPathFor(canonicalNonprofitId), 'mismatched_nonprofit_route');
    }

    return allow(canonicalNonprofitId);
  }

  if (identityType === 'platform_admin') {
    if (normalizedRequestedId) {
      return allow(normalizedRequestedId, 'platform_admin_explicit_dashboard');
    }

    if (canonicalNonprofitId) {
      return redirect(dashboardPathFor(canonicalNonprofitId), 'platform_admin_default_dashboard');
    }

    // The admin console is not part of the live workflow (it moves to its
    // own deployment). A platform admin without a workspace gets the same
    // recovery path as any other identity missing a nonprofit link.
    return redirect('/access-retry', 'platform_admin_without_nonprofit', null);
  }

  return hasPendingClaim
    ? redirect(buildClaimPath({ status: 'pending' }), 'unknown_identity_pending_claim', null)
    : redirect('/access-retry', 'unknown_identity', null);
}
