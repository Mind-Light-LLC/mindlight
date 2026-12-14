/**
 * Who counts as an ORGANIZATION ADMIN, on the Edge.
 *
 * This is the server copy of the client rule
 * `canManageNonprofitOrganizationSettings` in `src/lib/nonprofitTeamRoles.ts`,
 * which is what `WorkspaceDataContext` exposes as `canManageOrganizationSettings`
 * and what the workspace rail's `orgAdminOnly` tabs (Compliance among them)
 * check. Same four facts, same order: the platform admin, the organization's
 * owner (`nonprofits.owner_id`), or an ACTIVE team row whose role is one of the
 * leadership roles below.
 *
 * Mirrored rather than imported (the browser and Deno runtimes share no module
 * path). The role list is pinned by `philv3-compliance-admin-gate.test.ts`
 * against the client file, so the two cannot drift apart silently.
 *
 * Known sibling: `nonprofit-api/lib/philSpendVisibility.ts` (2026-09-14) carries
 * its own copy of this rule and omits the `owner` team role. It should adopt
 * this module in its own cell. Pure. No `any`. No em dashes.
 */

/** The client's `DASHBOARD_LEADERSHIP_ROLES`, verbatim. */
export const ORG_ADMIN_TEAM_ROLES: readonly string[] = [
  'owner',
  'founder',
  'executive_director',
  'admin',
];

export interface OrgAdminInput {
  userId: string | null | undefined;
  /** `profiles.user_type` of the caller. */
  userType: string | null | undefined;
  /** `nonprofits.owner_id` of the organization. */
  nonprofitOwnerId: string | null | undefined;
  /** `nonprofit_team.role` of the caller's ACTIVE membership, if any. */
  teamRole: string | null | undefined;
}

/** True when the caller manages this organization's settings (the admin rule). */
export function isOrgAdmin(input: OrgAdminInput): boolean {
  if (!input.userId) return false;
  if (input.userType === 'platform_admin') return true;
  if (input.nonprofitOwnerId && input.nonprofitOwnerId === input.userId) {
    return true;
  }
  return typeof input.teamRole === 'string' && ORG_ADMIN_TEAM_ROLES.includes(input.teamRole);
}
