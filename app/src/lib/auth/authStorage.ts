/**
 * Browser-storage cleanup for sign-out.
 *
 * Both sign-out paths (the explicit `signOut()` call and the `SIGNED_OUT`
 * event, which also fires when another tab signs out) have to leave no
 * mindlight-prefixed keys behind, or the next account inherits the previous
 * one's cached workspace. Extracted from AuthContext so the provider carries
 * lifecycle logic rather than two near-identical key sweeps.
 */
import { clearAuthHandoff } from './authHandoff';

/** Keys we own outside the `mindlight_` prefix. */
const EXTRA_KEYS = ['dashboard_widgets', 'pending_claim'];

const isMindlightKey = (key: string | null): key is string =>
  !!key && (key.startsWith('mindlight_') || EXTRA_KEYS.includes(key));

const sweep = (store: Storage) => {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (isMindlightKey(key)) keysToRemove.push(key);
    }
    keysToRemove.forEach((key) => store.removeItem(key));
  } catch {
    /* noop */
  }
};

/** Drop every mindlight sessionStorage key, then the auth handoff. */
export const clearMindlightSessionStorage = () => {
  sweep(sessionStorage);
  clearAuthHandoff();
};

/** Drop every mindlight localStorage key. */
export const clearMindlightLocalStorage = () => {
  sweep(localStorage);
};
