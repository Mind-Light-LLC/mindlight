import {
  normalizeStaffDashboardAllowlist,
  type AssignableDashboardTabMeta,
} from '@lib/workspaceDashboardAllowlist';
import { isDashboardLeadershipRole } from '@lib/nonprofitTeamRoles';
import { formatRoleLabel } from '../settings/constants';
import type { OrgMapMember } from './orgMapTypes';

/** Read-only copy for staff browsing peers (matches runtime nav when restricted). */
export function describeWorkspaceVisibilityForPeer(
  member: OrgMapMember,
  tabsMeta: AssignableDashboardTabMeta[],
): string {
  if (isDashboardLeadershipRole(member.role)) {
    return 'Workspace visibility: full sidebar (leadership).';
  }
  const raw = member.dashboard_allowed_tabs;
  if (raw == null) {
    return 'Workspace visibility: full sidebar (all standard areas).';
  }
  const ids = normalizeStaffDashboardAllowlist(raw);
  const labelById = new Map(tabsMeta.map((t) => [t.id, t.label]));
  const labels = ids.map((id) => labelById.get(id) || id);
  return `Workspace visibility: ${labels.join(', ')}.`;
}

export { formatRoleLabel };
