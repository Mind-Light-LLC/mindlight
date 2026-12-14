/**
 * The typed reviewer-role model for the grant Review and Approval chain.
 *
 * Four reviewer roles in canonical display order, each with a human label, plus
 * the set of roles required for overall readiness. Pure data and helpers, no
 * React, no `any`. The role union itself is owned by the `@api` layer
 * (`grantApprovals.types`) and re-exported through the `@api` barrel; this feature
 * module layers the display and governance model on top of it.
 *
 * The required-roles set is a single named constant so E2/E3 can make it
 * configurable per grant without a schema change. For this foundation slice all
 * four roles are required for `readiness === 'approved'`.
 */

import type { ReviewerRole } from '@api';

/** Canonical order the chain renders in: grants_lead, program, finance, executive. */
export const REVIEWER_ROLES: readonly ReviewerRole[] = [
  'grants_lead',
  'program',
  'finance',
  'executive',
] as const;

/** Human labels for each reviewer role. No em dashes. */
export const REVIEWER_ROLE_LABELS: Record<ReviewerRole, string> = {
  grants_lead: 'Grants lead',
  program: 'Program',
  finance: 'Finance',
  executive: 'Executive',
};

/**
 * Roles required for overall readiness to reach `approved`. All four for E1; kept
 * as one constant so a later slice can narrow the set per grant.
 */
export const REQUIRED_REVIEWER_ROLES: readonly ReviewerRole[] = REVIEWER_ROLES;

/** The display label for a reviewer role. */
export function reviewerRoleLabel(role: ReviewerRole): string {
  return REVIEWER_ROLE_LABELS[role];
}
