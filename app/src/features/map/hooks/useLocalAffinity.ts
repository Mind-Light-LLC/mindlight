import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Local (browser-only) interest signal for the discovery map.
 *
 * Tracks what categories and locations a returning anonymous visitor engages
 * with on /map so the personalized chips above the search bar can lean toward
 * what they care about. This is intentionally a small, transparent
 * localStorage blob — no server, no PII, just counts and recent strings.
 *
 *   - Category affinity:  category id → engagement count (chip clicks,
 *                          marker clicks, etc.).
 *   - Recent locations:   newest-first list of place strings the user has
 *                          searched/clicked, capped to MAX_RECENT_LOCATIONS.
 *
 * Future: a server-side affinity layer can read `useProfile()` and merge with
 * these local counts, but Tier 1 (server interests) isn't wired yet because
 * `profiles` doesn't have a dedicated interests column today.
 */

const STORAGE_KEY = 'mindlight.discoveryAffinity.v1';
const MAX_RECENT_LOCATIONS = 5;

export interface AffinitySnapshot {
  /** Map of category id → engagement count. */
  categoryAffinity: Record<string, number>;
  /** Newest-first list of recent location strings. */
  recentLocations: string[];
  /** Wall-clock ms of the last write — useful for debouncing / debug. */
  lastUpdated: number;
}

const EMPTY_SNAPSHOT: AffinitySnapshot = {
  categoryAffinity: {},
  recentLocations: [],
  lastUpdated: 0,
};

function readSnapshot(): AffinitySnapshot {
  if (typeof window === 'undefined') return EMPTY_SNAPSHOT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_SNAPSHOT;
    const parsed = JSON.parse(raw) as Partial<AffinitySnapshot> | null;
    if (!parsed || typeof parsed !== 'object') return EMPTY_SNAPSHOT;
    return {
      categoryAffinity:
        parsed.categoryAffinity && typeof parsed.categoryAffinity === 'object'
          ? Object.fromEntries(
              Object.entries(parsed.categoryAffinity).filter(
                ([, v]) => typeof v === 'number' && Number.isFinite(v),
              ),
            )
          : {},
      recentLocations: Array.isArray(parsed.recentLocations)
        ? parsed.recentLocations.filter((s): s is string => typeof s === 'string')
        : [],
      lastUpdated: typeof parsed.lastUpdated === 'number' ? parsed.lastUpdated : 0,
    };
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

function writeSnapshot(snapshot: AffinitySnapshot) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    /* quota / private mode / disabled storage — silently ignore */
  }
}

export interface UseLocalAffinityResult {
  snapshot: AffinitySnapshot;
  /** Increment the engagement count for a category. No-op for falsy ids. */
  recordCategoryEngagement: (categoryId: string | null | undefined, weight?: number) => void;
  /** Push a location to the front of the recents list (deduped). */
  recordLocationEngagement: (location: string | null | undefined) => void;
  /** Wipe the local affinity blob (debug / "reset my prompts" UX). */
  reset: () => void;
}

export function useLocalAffinity(): UseLocalAffinityResult {
  // Lazily initialize from localStorage on first render. Server-side renders
  // start with the empty snapshot and the useEffect below replaces it on
  // hydrate, which is fine because chips are session-stable per `useDiscoveryChips`.
  const [snapshot, setSnapshot] = useState<AffinitySnapshot>(EMPTY_SNAPSHOT);
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    setSnapshot(readSnapshot());
  }, []);

  const recordCategoryEngagement = useCallback(
    (categoryId: string | null | undefined, weight = 1) => {
      if (!categoryId) return;
      setSnapshot((prev) => {
        const next: AffinitySnapshot = {
          ...prev,
          categoryAffinity: {
            ...prev.categoryAffinity,
            [categoryId]: (prev.categoryAffinity[categoryId] ?? 0) + weight,
          },
          lastUpdated: Date.now(),
        };
        writeSnapshot(next);
        return next;
      });
    },
    [],
  );

  const recordLocationEngagement = useCallback((location: string | null | undefined) => {
    if (!location) return;
    const trimmed = location.trim();
    if (!trimmed) return;
    setSnapshot((prev) => {
      const filtered = prev.recentLocations.filter((entry) => entry !== trimmed);
      const next: AffinitySnapshot = {
        ...prev,
        recentLocations: [trimmed, ...filtered].slice(0, MAX_RECENT_LOCATIONS),
        lastUpdated: Date.now(),
      };
      writeSnapshot(next);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    setSnapshot(EMPTY_SNAPSHOT);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* noop */
      }
    }
  }, []);

  return { snapshot, recordCategoryEngagement, recordLocationEngagement, reset };
}
