/**
 * GRANTS_APPROVAL_PHIL flag (Grants Wave E3).
 *
 * When false (default), the Review and Approval sign-off writes go through the
 * unchanged E1 path (`useGrantApprovals.recordEvent` -> user-session RLS insert).
 * Set VITE_GRANTS_APPROVAL_PHIL=1 in your .env.local to route sign-offs through the
 * flag-gated phil-v3 `grant_approval` action instead. This flag defaults off so
 * merging the wave is inert: the exact E1 behavior stays live until it is on.
 *
 * Pattern mirrors src/features/grants/grants-view/grantsFlags.ts (VITE_ client-side flag).
 */
export function isGrantApprovalPhilEnabled(): boolean {
  return import.meta.env.VITE_GRANTS_APPROVAL_PHIL === '1';
}
