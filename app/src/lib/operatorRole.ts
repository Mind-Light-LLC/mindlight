/**
 * The approval role a team member holds, as the database enforces it.
 *
 * `nonprofit_team.operator_role` is one of five values (the table's check
 * constraint) or NULL. NULL means "derive from the legacy `role`", non-NULL is a
 * deliberate override; the DB default that made every row look deliberate was
 * dropped in `20260721143000_governance_approver_enforcement.sql`.
 *
 * The mapping below is the client-side mirror of `effectiveOperatorRole` in
 * `supabase/functions/_shared/philApproverResolverShared.ts`, which itself
 * mirrors `philEnterprise.mapLegacyRoleToOperatorRole`. The three must stay in
 * lockstep: this one decides what the Staffing directory SHOWS, the Edge one
 * decides what a write is ALLOWED, and a drift between them is a screen that
 * claims an authority the server refuses (or the reverse).
 */

export const OPERATOR_ROLES = ['viewer', 'operator', 'approver', 'admin', 'owner'] as const;

export type OperatorRole = (typeof OPERATOR_ROLES)[number];

/** Seniority, 0 = least. Same numbers as `OPERATOR_ROLE_RANK` on the Edge side. */
export const OPERATOR_ROLE_RANK: Record<OperatorRole, number> = {
  viewer: 0,
  operator: 1,
  approver: 2,
  admin: 3,
  owner: 4,
};

/** The floor a routed decision demands. Below it, a person prepares work and cannot decide it. */
export const APPROVER_FLOOR: OperatorRole = 'approver';

/** What each role means on screen, in the words the picker shows next to it. */
export const OPERATOR_ROLE_COPY: Record<OperatorRole, { label: string; description: string }> = {
  viewer: { label: 'Viewer', description: 'Reads the workspace; cannot prepare or decide work.' },
  operator: {
    label: 'Operator',
    description: 'Prepares work and sends it for approval; cannot decide it.',
  },
  approver: { label: 'Approver', description: 'Decides work that is routed to them.' },
  admin: { label: 'Admin', description: 'Approver, plus settings and the team.' },
  owner: { label: 'Owner', description: 'Everything, including billing and roles.' },
};

export const isOperatorRole = (value: unknown): value is OperatorRole =>
  typeof value === 'string' && (OPERATOR_ROLES as readonly string[]).includes(value);

const clean = (value: string | null | undefined): string =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

/**
 * The role the server will enforce for this membership: the explicit override
 * when one is set, else the legacy role mapped the way the Edge resolver maps it.
 */
export function effectiveOperatorRole(member: {
  role?: string | null;
  operator_role?: string | null;
}): OperatorRole {
  const explicit = clean(member.operator_role);
  if (isOperatorRole(explicit)) return explicit;
  switch (clean(member.role)) {
    case 'owner':
    case 'founder':
      return 'owner';
    case 'admin':
    case 'executive_director':
      return 'admin';
    case 'board_chair':
    case 'board_member':
      return 'approver';
    case 'volunteer':
    case 'guest':
      return 'viewer';
    default:
      return 'operator';
  }
}

/** True when the role may decide routed work (the same floor the Edge gate and RLS hold). */
export const canDecideRoutedWork = (role: OperatorRole): boolean =>
  OPERATOR_ROLE_RANK[role] >= OPERATOR_ROLE_RANK[APPROVER_FLOOR];

/**
 * True when the row carries an explicit override. The picker shows "(set)" for
 * these and "(from role)" otherwise, so a reader can tell a decision from a default.
 */
export const hasExplicitOperatorRole = (member: { operator_role?: string | null }): boolean =>
  isOperatorRole(clean(member.operator_role));
