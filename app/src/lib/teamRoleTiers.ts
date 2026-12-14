/**
 * Client mirror of the DB team-role tier model and invite gate.
 *
 * Source of truth: `public.nonprofit_team_role_tier` and
 * `public.can_manage_nonprofit_team_role` (migration
 * 20260706081144_fix_team_invite_flow.sql). Keep in lockstep — the DB
 * enforces these rules via RLS; this mirror only decides what UI to show.
 */

export const TEAM_ROLE_TIER: Record<string, number> = {
  founder: 0,
  owner: 0,
  executive_director: 0,
  board_chair: 0,
  admin: 1,
  board_member: 1,
  director: 2,
  development_director: 2,
  program_director: 2,
  finance: 2,
  operations: 2,
  manager: 3,
  staff: 4,
  member: 4,
  volunteer: 5,
  intern: 6,
};

/** Capability that extends invite rights to members below leadership tier. */
export const TEAM_INVITE_CAPABILITY = 'feature:team_management';

/** DB parity: NULL/unknown roles fail closed to tier 99 (the SQL ELSE arm). */
export const getTeamRoleTier = (role?: string | null, fallback = 99): number => {
  if (!role || role === 'none') return fallback;
  return TEAM_ROLE_TIER[role.toLowerCase()] ?? fallback;
};

/**
 * Invite ("add") gate. Leadership (tier <= 1) invites same-tier or below by
 * default; anyone else needs the settings-granted TEAM_INVITE_CAPABILITY on
 * their nonprofit_team row and can only invite strictly below their tier.
 */
export const canInviteTeamRole = (
  actorRole: string | null | undefined,
  targetRole: string | null | undefined,
  actorCapabilities: readonly string[] = [],
): boolean => {
  const actorTier = getTeamRoleTier(actorRole);
  if (!Number.isFinite(actorTier)) return false;
  const targetTier = getTeamRoleTier(targetRole);
  if (actorTier <= 1) return targetTier >= actorTier;
  return actorCapabilities.includes(TEAM_INVITE_CAPABILITY) && targetTier > actorTier;
};
