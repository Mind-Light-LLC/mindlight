/**
 * Advisory client-side gate for recording an approval sign-off.
 *
 * This is a convenience gate only: it hides or disables the sign-off control for a
 * non-leadership member so the UI reads honestly. It is NOT the security boundary.
 * RLS on `grant_approval_events` (nonprofit_team membership) remains the server
 * authority for tenant scoping, and per-reviewer-role enforcement is deferred to a
 * later governance slice. Kept in one small, unit-testable place so its
 * advisory-only nature is documented once.
 *
 * The input is the existing `isAdminOrFounder` boolean from `useWorkspace`
 * (`@contexts/WorkspaceContext`), which derives from `nonprofit_team.role` via
 * `isDashboardLeadershipRole`. Any leadership member may record any reviewer-role
 * sign-off in this foundation slice.
 */

/** True when the current member may record a sign-off (advisory only). */
export function canSignOff(isAdminOrFounder: boolean): boolean {
  return isAdminOrFounder;
}
