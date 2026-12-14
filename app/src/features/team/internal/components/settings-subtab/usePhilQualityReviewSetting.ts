/**
 * Load and persist the workspace opt-out from Phil quality review.
 *
 * WHY THIS EXISTS AS A WRITER AND NOT A LOCAL FLAG. `philAutonomyStore`'s header
 * records what happens otherwise: the autonomy level lived in localStorage, the
 * Edge read `team_settings`, and every workspace in production resolved to the
 * default no matter what the UI showed. A privacy control with no writer is a
 * picture of a control. Writes go through `savePhilQualityReview`, which merges
 * into the shared `team_settings` bag.
 *
 * A failed write reverts the switch, so the control never claims a state the
 * database does not hold. There is no optimistic-success path here for the same
 * reason `useTeamSettings` removed one: `api.update` resolves `{ data, error }`
 * rather than throwing, so a write rejected by RLS used to render as a green
 * toast over a change that never landed.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_PHIL_QUALITY_REVIEW_ENABLED,
  fetchNonprofitConfidentialMode,
  fetchPhilQualityReview,
  savePhilQualityReview,
} from '@api';
import { useToast } from '@components/ui/Toast';

export function usePhilQualityReviewSetting(nonprofitId: string | null | undefined) {
  const [enabled, setEnabled] = useState<boolean>(DEFAULT_PHIL_QUALITY_REVIEW_ENABLED);
  const [confidentialModeActive, setConfidentialModeActive] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const savedRef = useRef<boolean>(DEFAULT_PHIL_QUALITY_REVIEW_ENABLED);
  // The receipt door (DR-007), stable for the life of the provider, so it is
  // safe in `select`'s deps.
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;
    setHasLoaded(false);
    if (!nonprofitId) {
      setConfidentialModeActive(false);
      setHasLoaded(true);
      return undefined;
    }
    (async () => {
      const [loaded, confidential] = await Promise.all([
        fetchPhilQualityReview(nonprofitId),
        typeof fetchNonprofitConfidentialMode === 'function'
          ? fetchNonprofitConfidentialMode(nonprofitId).catch(() => false)
          : Promise.resolve(false),
      ]);
      if (cancelled) return;
      savedRef.current = loaded;
      setEnabled(loaded);
      setConfidentialModeActive(Boolean(confidential));
      setHasLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  const select = useCallback(
    async (next: boolean) => {
      if (!nonprofitId || confidentialModeActive || next === savedRef.current || saving) return;
      const previous = savedRef.current;
      setEnabled(next);
      setSaving(true);
      try {
        const saved = await savePhilQualityReview(nonprofitId, next);
        savedRef.current = saved;
        toast.success(
          saved ? 'Quality review turned on.' : 'Quality review turned off for this workspace.',
        );
      } catch (err) {
        console.error('Failed to save the Phil quality-review setting:', err);
        setEnabled(previous);
        toast.error('Could not save the quality review setting. Change reverted.');
      } finally {
        setSaving(false);
      }
    },
    [confidentialModeActive, nonprofitId, saving, toast],
  );

  return { enabled, confidentialModeActive, select, hasLoaded, saving };
}
