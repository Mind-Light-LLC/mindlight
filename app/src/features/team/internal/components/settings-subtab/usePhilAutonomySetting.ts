/**
 * Load and persist the workspace Phil autonomy level.
 *
 * Writes go through `savePhilAutonomyLevel` (team_settings merge), not
 * localStorage. A failed write reverts the radio so the control never lies.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_PHIL_AUTONOMY_LEVEL,
  fetchPhilAutonomyLevel,
  savePhilAutonomyLevel,
  type PhilAutonomyLevel,
} from '@api';
import { useToast } from '@components/ui/Toast';

export function usePhilAutonomySetting(nonprofitId: string | null | undefined) {
  const [level, setLevel] = useState<PhilAutonomyLevel>(DEFAULT_PHIL_AUTONOMY_LEVEL);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const savedRef = useRef<PhilAutonomyLevel>(DEFAULT_PHIL_AUTONOMY_LEVEL);
  // The receipt door (DR-007), stable for the life of the provider, so it is
  // safe in `select`'s deps. Until 2026-09-02 this hook latched it in a ref
  // because the provider rebuilt the door per render.
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;
    if (!nonprofitId) {
      setHasLoaded(true);
      return undefined;
    }
    (async () => {
      const loaded = await fetchPhilAutonomyLevel(nonprofitId);
      if (cancelled) return;
      savedRef.current = loaded;
      setLevel(loaded);
      setHasLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  const select = useCallback(
    async (next: PhilAutonomyLevel) => {
      if (!nonprofitId || next === savedRef.current || saving) return;
      const previous = savedRef.current;
      setLevel(next);
      setSaving(true);
      try {
        const saved = await savePhilAutonomyLevel(nonprofitId, next);
        savedRef.current = saved;
        toast.success('Phil autonomy updated.');
      } catch (err) {
        console.error('Failed to save Phil autonomy:', err);
        setLevel(previous);
        toast.error('Could not save Phil autonomy. Change reverted.');
      } finally {
        setSaving(false);
      }
    },
    [nonprofitId, saving, toast],
  );

  return { level, select, hasLoaded, saving };
}
