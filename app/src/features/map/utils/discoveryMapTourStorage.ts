import { profileApi } from '@api';

/**
 * First-open Discovery Map walkthrough: anonymous visitors track "seen" in
 * localStorage; signed-in users track it on `profiles.map_tour_seen_at`
 * (nullable timestamptz). `mergeMapTourSeenToProfile` migrates the local flag
 * to the profile on first sign-in, mirroring `mergeLocalFavoritesToProfile`.
 */

const TOUR_SEEN_KEY = 'map_tour_seen';

export function hasSeenMapTourLocally(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(TOUR_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markMapTourSeenLocally(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TOUR_SEEN_KEY, '1');
  } catch {
    /* ignore */
  }
}

/** Shared write path: stamp `profiles.map_tour_seen_at` for auth.uid() (self-manage RLS covers it). */
export async function markMapTourSeenOnProfile(profileId: string): Promise<void> {
  if (!profileId) return;
  await profileApi.updateProfile(profileId, { map_tour_seen_at: new Date().toISOString() });
}

/** After sign-in, promote a local "seen" flag to the profile so it never re-shows. */
export async function mergeMapTourSeenToProfile(profileId: string): Promise<void> {
  if (!profileId || typeof window === 'undefined') return;
  if (!hasSeenMapTourLocally()) return;

  await markMapTourSeenOnProfile(profileId);

  try {
    localStorage.removeItem(TOUR_SEEN_KEY);
  } catch {
    /* ignore */
  }
}
