/**
 * Team roles treated as nonprofit leadership for dashboard UX parity
 * (trial messaging, sidebar capability bypasses, etc.).
 *
 * Keep in sync with settings Phil governance `ADMIN_TEAM_ROLES` and
 * `useOrganization` admin role lists.
 */
export const DASHBOARD_LEADERSHIP_ROLES: readonly string[] = [
  'owner',
  'founder',
  'executive_director',
  'admin',
];

export function isDashboardLeadershipRole(role: string | undefined | null): boolean {
  if (!role) return false;
  return DASHBOARD_LEADERSHIP_ROLES.includes(role);
}

/** Who may change org-wide dashboard settings (team, billing, security, map profile, integrations, etc.). */
export function canManageNonprofitOrganizationSettings(params: {
  userId?: string | null;
  userType?: string | null;
  /** nonprofits.owner_id (the org creator). Was mistakenly wired to a
   * nonexistent `created_by` column, so this fallback never fired. */
  nonprofitOwnerId?: string | null;
  teamRole?: string | null;
}): boolean {
  const { userId, userType, nonprofitOwnerId, teamRole } = params;
  if (!userId) return false;
  if (userType === 'platform_admin') return true;
  if (nonprofitOwnerId && nonprofitOwnerId === userId) return true;
  return isDashboardLeadershipRole(teamRole);
}
