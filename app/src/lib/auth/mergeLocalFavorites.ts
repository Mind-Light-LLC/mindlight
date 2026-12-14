import { impactApi } from '@api';

const FAVORITES_KEY = 'favorites';

/**
 * After community sign-in, persist guest localStorage favorites to saved_nonprofits.
 */
export async function mergeLocalFavoritesToProfile(profileId: string): Promise<void> {
  if (!profileId || typeof window === 'undefined') return;

  let ids: string[] = [];
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;
    ids = parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch {
    return;
  }

  if (ids.length === 0) return;

  await Promise.allSettled(
    ids.map((nonprofitId) => impactApi.saveNonprofit(profileId, nonprofitId)),
  );

  try {
    localStorage.removeItem(FAVORITES_KEY);
    window.dispatchEvent(new Event('favoritesUpdated'));
  } catch {
    /* ignore */
  }
}
