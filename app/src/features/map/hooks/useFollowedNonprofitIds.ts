import { useEffect, useState } from 'react';
import { impactApi } from '@api';

/** Shared frozen empty set so disabled callers get a stable identity (donor zero-change). */
const EMPTY_FOLLOWED_IDS: ReadonlySet<string> = new Set<string>();

/** Minimal row shape read from `saved_nonprofits` (donor-RLS-scoped). */
type SavedNonprofitRow = { nonprofit_id?: string | null };

export interface UseFollowedNonprofitIdsOptions {
  profileId: string | null;
  enabled: boolean;
}

/**
 * Profile-persisted follows for the funder lens, read through the existing
 * `impactApi.getSavedNonprofits` path (`saved_nonprofits` rows, the shared
 * follow mechanism the donor hub and favorites merge already write).
 *
 * Contract:
 * - `enabled: false` or a null `profileId` performs no fetch and returns the
 *   shared empty set, so non-funder personas see zero behavior change.
 * - Refetches on the existing `favoritesUpdated` window event (dispatched by
 *   `mergeLocalFavoritesToProfile` and the save/unsave toggles), so first
 *   sign-in merges surface without a reload.
 * - Errors degrade to the empty set. The highlight is an affordance, not data
 *   truth; it must never block the map.
 */
export function useFollowedNonprofitIds(
  options: UseFollowedNonprofitIdsOptions,
): ReadonlySet<string> {
  const { profileId, enabled } = options;
  const [followedIds, setFollowedIds] = useState<ReadonlySet<string>>(EMPTY_FOLLOWED_IDS);

  useEffect(() => {
    if (!enabled || !profileId) {
      setFollowedIds(EMPTY_FOLLOWED_IDS);
      return undefined;
    }

    let cancelled = false;

    const load = async () => {
      try {
        const { data, error } = await impactApi.getSavedNonprofits(profileId);
        if (cancelled) return;
        if (error || !Array.isArray(data)) {
          setFollowedIds(EMPTY_FOLLOWED_IDS);
          return;
        }
        const ids = (data as SavedNonprofitRow[])
          .map((row) => row?.nonprofit_id)
          .filter((id): id is string => typeof id === 'string' && id.length > 0);
        setFollowedIds(ids.length > 0 ? new Set(ids) : EMPTY_FOLLOWED_IDS);
      } catch {
        if (!cancelled) setFollowedIds(EMPTY_FOLLOWED_IDS);
      }
    };

    void load();

    const onFavoritesUpdated = () => {
      void load();
    };
    window.addEventListener('favoritesUpdated', onFavoritesUpdated);

    return () => {
      cancelled = true;
      window.removeEventListener('favoritesUpdated', onFavoritesUpdated);
    };
  }, [enabled, profileId]);

  return followedIds;
}
