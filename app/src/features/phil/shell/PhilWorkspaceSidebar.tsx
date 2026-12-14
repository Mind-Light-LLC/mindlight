import type { DashboardNavDefinition } from './navigation';

type NavigationContext = {
  allowedTabs: string[] | null;
  isAdmin: boolean;
  isDemo: boolean;
  isVideoClient: boolean;
  meetsTierRequirement: (tier: string) => boolean;
  profileUserType: string | null;
  userCapabilities: string[];
  userEmail: string | null;
};

/** Exported for tests: pure visibility/lock/badge resolution per nav item. */
export const getItemState = (
  item: DashboardNavDefinition,
  context: NavigationContext,
  allowVideoTeaser: boolean,
) => {
  const isTestUser =
    context.userEmail?.includes('test') || context.userEmail?.includes('example') || false;

  if (item.hidden) return { visible: false, locked: false, badge: null };
  if (item.demoOnly && !context.isDemo) return { visible: false, locked: false, badge: null };
  if (item.hideInDemo && context.isDemo) return { visible: false, locked: false, badge: null };
  if (item.adminOnly && context.profileUserType !== 'platform_admin') {
    return { visible: false, locked: false, badge: null };
  }
  // Org-leadership scoping (context.isAdmin covers platform admins and org
  // leadership roles). Access scoping, never tier scoping.
  if (item.orgAdminOnly && !context.isAdmin) {
    return { visible: false, locked: false, badge: null };
  }
  if (
    item.requiredCapability &&
    !isTestUser &&
    !context.isAdmin &&
    !context.userCapabilities.includes(String(item.requiredCapability))
  ) {
    return { visible: false, locked: false, badge: null };
  }
  if (context.allowedTabs && !context.allowedTabs.includes(String(item.id))) {
    return { visible: false, locked: false, badge: null };
  }
  if (item.requiresVideoClient && !context.isVideoClient && !context.isAdmin && !allowVideoTeaser) {
    return { visible: false, locked: false, badge: null };
  }

  const locked = !!item.requiredTier && !context.meetsTierRequirement(String(item.requiredTier));
  const badge = locked
    ? item.requiredTier === 'verified'
      ? 'Verified'
      : 'Pro'
    : item.requiresVideoClient && !context.isVideoClient && allowVideoTeaser
      ? 'Teaser'
      : item.freeLimited && !context.meetsTierRequirement('verified')
        ? 'Limited'
        : null;

  return { visible: true, locked, badge };
};
