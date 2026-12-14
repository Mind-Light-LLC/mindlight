// ═══════════════════════════════════════════════════════════════════════════════
// DEMO WORKSPACE CACHE
// The provisioner that once lived here (get / cache / verify / provision) was
// never exported and had no caller; only the sign-out clear survives.
// ═══════════════════════════════════════════════════════════════════════════════

const DEMO_CACHE_KEY = 'mindlight_demo_workspace';

/**
 * Clear the cached demo workspace (called on sign-out).
 */
export const clearDemoWorkspace = () => {
  try {
    localStorage.removeItem(DEMO_CACHE_KEY);
  } catch {
    // noop
  }
};
