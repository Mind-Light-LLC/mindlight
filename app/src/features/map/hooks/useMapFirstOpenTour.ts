import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import {
  hasSeenMapTourLocally,
  markMapTourSeenLocally,
  markMapTourSeenOnProfile,
  mergeMapTourSeenToProfile,
} from '../utils/discoveryMapTourStorage';

export interface UseMapFirstOpenTourResult {
  /** True until the visitor has finished, skipped, or closed the tour once. */
  shouldShow: boolean;
  /** Marks the tour seen (profile for signed-in visitors, localStorage otherwise) and hides it now. */
  dismiss: () => void;
}

/**
 * First-open Discovery Map walkthrough visibility. Signed-in visitors are
 * tracked on `profiles.map_tour_seen_at` (never re-shows on any device);
 * anonymous visitors are tracked in localStorage, merged into the profile on
 * first sign-in via `mergeMapTourSeenToProfile` (mirrors
 * `mergeLocalFavoritesToProfile`'s anon-to-auth pattern).
 */
export function useMapFirstOpenTour(): UseMapFirstOpenTourResult {
  const { user } = useAuth() as { user?: { id?: string } | null };
  const { profile, profileLoading } = useProfile() as {
    profile: Record<string, unknown> | null;
    profileLoading: boolean;
  };
  const userId = user?.id ?? null;
  const mergedRef = useRef(false);
  const [dismissedThisSession, setDismissedThisSession] = useState(false);

  useEffect(() => {
    if (!userId || mergedRef.current) return;
    mergedRef.current = true;
    void mergeMapTourSeenToProfile(userId);
  }, [userId]);

  const dismiss = useCallback(() => {
    setDismissedThisSession(true);
    if (userId) {
      void markMapTourSeenOnProfile(userId);
    } else {
      markMapTourSeenLocally();
    }
  }, [userId]);

  const shouldShow = useMemo(() => {
    if (dismissedThisSession) return false;
    if (userId) {
      // Wait for the profile to resolve before deciding, so a returning
      // visitor never sees a flash of the tour before map_tour_seen_at loads.
      if (profileLoading) return false;
      return !profile?.map_tour_seen_at;
    }
    return !hasSeenMapTourLocally();
  }, [dismissedThisSession, profile, profileLoading, userId]);

  return { shouldShow, dismiss };
}
