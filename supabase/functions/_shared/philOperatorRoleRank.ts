/**
 * Canonical `operator_role` seniority ranking for `nonprofit_team`.
 *
 * Single source of truth so role-aware modules can rank or gate by approval
 * authority without importing the larger `philEnterprise.ts` (which carries the
 * full operational-org loaders). `philEnterprise.ts` re-exports this map, so
 * existing consumers are unchanged.
 *
 * Higher number = more authority. `approver` is the floor that may sign off on
 * a routed work item.
 */
export const OPERATOR_ROLE_RANK: Record<string, number> = {
  viewer: 0,
  operator: 1,
  approver: 2,
  admin: 3,
  owner: 4,
};
