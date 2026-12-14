/**
 * The workspace a multi-org user last opened on purpose.
 *
 * An identity with two active memberships has no single "canonical" workspace:
 * the edge snapshot has to pick one, and it picks the oldest. Without this,
 * every reload and every bare `/dashboard` would drag a consultant back to the
 * first nonprofit they ever joined, undoing the switch they just made.
 *
 * It is a PREFERENCE, never an entitlement. `resolveDashboardAccess` only
 * honors it while the id is still in the user's active membership list, so a
 * removed member cannot pin themselves to a workspace they have left.
 */
const ACTIVE_WORKSPACE_KEY = 'mindlight_active_workspace_id';

export function readActiveWorkspaceId(): string | null {
  try {
    const stored = localStorage.getItem(ACTIVE_WORKSPACE_KEY);
    const trimmed = typeof stored === 'string' ? stored.trim() : '';
    return trimmed || null;
  } catch {
    return null;
  }
}

export function writeActiveWorkspaceId(nonprofitId: string | null | undefined): void {
  try {
    const trimmed = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
    if (!trimmed) {
      localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
      return;
    }
    localStorage.setItem(ACTIVE_WORKSPACE_KEY, trimmed);
  } catch {
    /* Private mode / storage disabled: the snapshot default still works. */
  }
}

export function clearActiveWorkspaceId(): void {
  try {
    localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
  } catch {
    /* ignore */
  }
}
