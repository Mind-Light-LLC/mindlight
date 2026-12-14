import { isDashboardEligibleIdentityType } from '@lib/dashboardAccess';
import { dashboardPathFor } from '@lib/dashboardPathFor';

export type PersonaCta = {
  primaryLabel: string;
  /** Short label for nav pills; falls back to primaryLabel when absent. */
  primaryCompactLabel?: string;
  primaryAction: 'link' | 'scroll' | 'openAuth';
  primaryHref?: string;
  secondaryLabel?: string;
  secondaryAction?: 'link' | 'scroll' | 'openAuth';
  secondaryHref?: string;
};

type WorkspaceAccess = {
  accessState?: string;
  nonprofitId?: string | null;
  identityType?: string;
};

/** Loose profile shape shared by persona routing and donor-context policy. */
export type ProfileLike = {
  user_type?: string | null;
  nonprofit_id?: string | null;
  /** The create-account door choice (donor | funder | nonprofit). Intent only, never entitlement. */
  account_intent?: string | null;
  workspaceAccess?: WorkspaceAccess | null;
} | null;

export function resolveDashboardUrlFromProfile(profile: ProfileLike): string {
  const workspaceAccess = profile?.workspaceAccess ?? null;
  if (
    workspaceAccess?.accessState === 'active_admin' ||
    workspaceAccess?.accessState === 'active_member'
  ) {
    return workspaceAccess?.nonprofitId
      ? dashboardPathFor(workspaceAccess.nonprofitId)
      : '/dashboard';
  }
  return profile?.nonprofit_id ? dashboardPathFor(profile.nonprofit_id) : '/dashboard';
}

export function hasDashboardWorkspace(profile: ProfileLike): boolean {
  const workspaceAccess = profile?.workspaceAccess ?? null;
  if (
    workspaceAccess?.accessState === 'active_admin' ||
    workspaceAccess?.accessState === 'active_member'
  ) {
    return Boolean(workspaceAccess.nonprofitId);
  }
  const identityType = workspaceAccess?.identityType || profile?.user_type || 'donor';
  return isDashboardEligibleIdentityType(identityType) && Boolean(profile?.nonprofit_id);
}

/**
 * Hero / marketing CTAs from auth + profile (wait for profile before nonprofit CTAs).
 *
 * Branch order (precedence is deliberate and tested):
 * 1. signed-out, 2. profile loading, 3. workspace (hasDashboardWorkspace),
 * 4. funder intent, 5. dashboard fallback.
 * Workspace always wins over `account_intent` (intent is a door choice,
 * never an entitlement); persona changes destinations and labels only,
 * never data or ranking. The public nav NEVER links to the platform admin
 * console, for any user_type: admin tooling is its own surface, not a
 * marketing CTA. The "My giving" CTA is parked until the map view returns;
 * signed-in users without a workspace get the dashboard door instead.
 */
export function resolvePublicPersonaCTAs(input: {
  user: { id: string } | null | undefined;
  profile: ProfileLike;
  profileLoading: boolean;
}): PersonaCta {
  if (!input.user) {
    return {
      primaryLabel: 'Get started',
      primaryAction: 'link',
      primaryHref: '/login',
    };
  }

  if (input.profileLoading && !input.profile) {
    return {
      primaryLabel: 'Loading…',
      primaryAction: 'scroll',
    };
  }

  if (hasDashboardWorkspace(input.profile)) {
    const dash = resolveDashboardUrlFromProfile(input.profile);
    return {
      primaryLabel: 'Go to dashboard',
      primaryCompactLabel: 'My dashboard',
      primaryAction: 'link',
      primaryHref: dash,
      secondaryLabel: 'Explore the map',
      secondaryAction: 'link',
      secondaryHref: '/map',
    };
  }

  const userType = input.profile?.user_type ?? 'donor';
  if (userType === 'platform_admin') {
    return {
      primaryLabel: 'Go to dashboard',
      primaryCompactLabel: 'My dashboard',
      primaryAction: 'link',
      primaryHref: resolveDashboardUrlFromProfile(input.profile),
      secondaryLabel: 'Explore the map',
      secondaryAction: 'link',
      secondaryHref: '/map',
    };
  }

  if (input.profile?.account_intent === 'funder') {
    return {
      primaryLabel: 'Funding desk',
      primaryCompactLabel: 'Funding desk',
      primaryAction: 'link',
      primaryHref: '/funder',
      secondaryLabel: 'Explore the map',
      secondaryAction: 'link',
      secondaryHref: '/map',
    };
  }

  return {
    primaryLabel: 'Go to dashboard',
    primaryCompactLabel: 'My dashboard',
    primaryAction: 'link',
    primaryHref: '/dashboard',
    secondaryLabel: 'Explore the map',
    secondaryAction: 'scroll',
  };
}
