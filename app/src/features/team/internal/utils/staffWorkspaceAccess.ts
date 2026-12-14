import { isDashboardLeadershipRole } from '@lib/nonprofitTeamRoles';

/** Sidebar mirrors nonprofit_team.dashboard_allowed_tabs; leadership always has full nav. */
export function staffWorkspaceAccessKind(member: {
  role?: string | null;
  dashboard_allowed_tabs?: string[] | null;
}): 'full' | 'custom' {
  if (isDashboardLeadershipRole(member.role ?? undefined)) return 'full';
  if (member.dashboard_allowed_tabs == null) return 'full';
  return 'custom';
}
