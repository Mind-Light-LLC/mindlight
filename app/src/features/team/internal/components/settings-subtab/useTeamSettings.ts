/**
 * Load and persist the four org-wide team toggles.
 *
 * WHAT WAS WRONG. `api.update` and `api.get` catch their own errors and return
 * `{ data, error }`; they do NOT throw. The old inline version awaited
 * `updateNonprofit(...)` without reading `error`, so a write rejected by RLS
 * still fell through to the success branch: the switch stayed flipped and a
 * green "turned on" toast appeared for a change that never reached the
 * database. Reloading put it back. Every save path here reads `error`.
 *
 * Three further ways the switch could disagree with the stored state, all
 * closed below:
 *   - a failed write left the UI flipped, so the control lied until reload;
 *   - the 1s debounce was cancelled by unmount, so navigating away within a
 *     second of a tap dropped the change silently;
 *   - the whole `team_settings` bag was overwritten from a mount-time snapshot,
 *     which deleted `philAutonomyLevel` whenever the initial read had failed.
 *
 * ACCEPTED RACE. Two admins saving different settings in the same second can
 * still clobber each other, exactly as `philAutonomyStore` documents. Solving
 * it needs a jsonb-merge RPC, which is red-tier work of its own.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { dashboardApi } from '@api';
import { useToast } from '@components/ui/Toast';
import { DEFAULT_TOGGLES, SETTING_LABELS } from './constants';
import {
  changedToggleKeys,
  mergeTogglesIntoBag,
  togglesFromBag,
  type TeamToggles,
  type ToggleKey,
} from './teamSettingsBag';

const SAVE_DEBOUNCE_MS = 1000;

export function useTeamSettings(nonprofitId: string | null | undefined) {
  const [toggles, setToggles] = useState<TeamToggles>(DEFAULT_TOGGLES);
  const [hasLoaded, setHasLoaded] = useState(false);
  // A read that failed is NOT an empty bag. Persisting on top of that assumption
  // would write defaults the user never saw over settings we never managed to
  // read, so the panel goes read-only instead.
  const [canPersist, setCanPersist] = useState(false);

  const savedRef = useRef<TeamToggles>(DEFAULT_TOGGLES);
  const togglesRef = useRef<TeamToggles>(DEFAULT_TOGGLES);
  togglesRef.current = toggles;

  // The receipt door (DR-007). Stable for the life of the provider
  // (`Toast.test.tsx` pins the identity), so it is safe in `persist`'s deps:
  // a dependency that changed per render would restart the debounce below on
  // every render and a steady stream of them could postpone the save for good.
  // Until 2026-09-02 the provider rebuilt the door per render and this hook
  // latched it in a ref for exactly that reason.
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;
    if (!nonprofitId) {
      setHasLoaded(true);
      setCanPersist(false);
      return undefined;
    }
    (async () => {
      try {
        const { data, error } = await dashboardApi.getNonprofit(nonprofitId);
        if (cancelled) return;
        if (error) throw error;
        const loaded = togglesFromBag(data?.team_settings);
        savedRef.current = loaded;
        setToggles(loaded);
        setCanPersist(true);
      } catch (err) {
        if (cancelled) return;
        console.error('Failed to load team settings:', err);
        setCanPersist(false);
        toast.error('Could not load team settings.');
      } finally {
        if (!cancelled) setHasLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, toast]);

  const persist = useCallback(
    async (attempted: TeamToggles, silent = false) => {
      const changed = changedToggleKeys(savedRef.current, attempted);
      if (changed.length === 0 || !nonprofitId) return;

      let saved = false;
      try {
        // Re-read rather than reuse the mount-time snapshot: `team_settings` is
        // shared with philAutonomyStore, and merging onto a stale bag is how the
        // other owner's key gets deleted.
        const { data, error: readError } = await dashboardApi.getNonprofit(nonprofitId);
        if (readError) throw readError;
        const merged = mergeTogglesIntoBag(data?.team_settings, attempted);
        const { error } = await dashboardApi.updateNonprofit(nonprofitId, {
          team_settings: merged,
        });
        if (error) throw error;
        saved = true;
      } catch (err) {
        console.error('Failed to save team settings:', err);
      }

      if (saved) {
        savedRef.current = attempted;
        if (silent) return;
        if (changed.length === 1) {
          const key = changed[0];
          const label = SETTING_LABELS[key] || 'Setting';
          toast.success(`${label} turned ${attempted[key] ? 'on' : 'off'}.`);
        } else {
          toast.success(`${changed.length} settings updated.`);
        }
        return;
      }

      // The write did not land, so put the switches back to what the database
      // actually holds. Only keys the user has not flipped again since the
      // attempt, so a rollback cannot discard a newer intent.
      setToggles((prev) => {
        const next = { ...prev };
        for (const key of changed) {
          if (prev[key] === attempted[key]) next[key] = savedRef.current[key];
        }
        return next;
      });
      if (!silent) toast.error('Could not save team settings. Change reverted.');
    },
    [nonprofitId, toast],
  );

  useEffect(() => {
    if (!hasLoaded || !canPersist) return undefined;
    if (changedToggleKeys(savedRef.current, toggles).length === 0) return undefined;
    const snapshot = toggles;
    const timer = setTimeout(() => {
      void persist(snapshot);
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [toggles, hasLoaded, canPersist, persist]);

  const persistRef = useRef(persist);
  persistRef.current = persist;
  const canPersistRef = useRef(canPersist);
  canPersistRef.current = canPersist;

  // Flush on unmount. The debounce effect above is declared first, so React runs
  // its cleanup (the clearTimeout) before this one: without a flush here, a tap
  // followed by navigating away inside one second was discarded silently.
  useEffect(
    () => () => {
      if (canPersistRef.current) void persistRef.current(togglesRef.current, true);
    },
    [],
  );

  const toggle = useCallback((key: ToggleKey) => {
    setToggles((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  return { toggles, toggle, hasLoaded, canPersist };
}
