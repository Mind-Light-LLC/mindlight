// ═══════════════════════════════════════════════════════════════════════════════
// NONPROFIT ID CACHE (User-Scoped)
// Persists the resolved nonprofit_id in localStorage so subsequent sessions
// skip the DB lookup entirely.  Keys are scoped per-user to prevent
// cross-account data leaks on shared browsers.
// ═══════════════════════════════════════════════════════════════════════════════

const KEY_PREFIX = 'mind_light_nonprofit_id';

/**
 * Build a user-scoped storage key.
 * Falls back to the legacy global key when no userId is provided
 * (shouldn't happen, but keeps things safe during migration).
 */
const storageKey = (userId) => (userId ? `${KEY_PREFIX}_${userId}` : KEY_PREFIX);

export const getCachedNonprofitId = (userId) => {
  try {
    return localStorage.getItem(storageKey(userId)) || null;
  } catch {
    return null;
  }
};

export const setCachedNonprofitId = (userId, nonprofitId) => {
  try {
    if (nonprofitId) {
      localStorage.setItem(storageKey(userId), nonprofitId);
    }
  } catch {
    // localStorage may be unavailable (e.g. private browsing quota)
  }
};

export const clearCachedNonprofitId = (userId) => {
  try {
    localStorage.removeItem(storageKey(userId));
  } catch {
    // noop
  }
};

/**
 * Clear ALL user-scoped nonprofit caches (used on sign-out).
 * Also removes the legacy global key for good measure.
 */
export const clearAllCachedNonprofitIds = () => {
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(KEY_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => localStorage.removeItem(key));
  } catch {
    // noop
  }
};
