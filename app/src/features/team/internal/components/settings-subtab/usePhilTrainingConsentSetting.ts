/**
 * Load and persist Phil training consent for one workspace.
 *
 * The displayed value comes from `useOrgFeatureFlags`, which is off until
 * `org_feature_flags` says `phil.training_consent` is enabled. The write goes
 * through `savePhilTrainingConsent`. A failed write leaves the switch where
 * the last successful read put it.
 */

import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { savePhilTrainingConsent } from '@api';
import { useToast } from '@components/ui/Toast';
import { useOrgFeatureFlags } from '@features/feature-flags';

export function usePhilTrainingConsentSetting(nonprofitId: string | null | undefined) {
  const flags = useOrgFeatureFlags(nonprofitId);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [override, setOverride] = useState<boolean | null>(null);

  const stored = flags.isEnabled('phil.training_consent');
  const enabled = override ?? stored;
  const hasLoaded = !flags.loading;
  const loadError = flags.error;

  const select = useCallback(
    async (next: boolean) => {
      if (!nonprofitId || saving || flags.loading || flags.error) return;
      if (next === enabled) return;
      setSaving(true);
      try {
        const saved = await savePhilTrainingConsent(nonprofitId, next);
        setOverride(saved.enabled);
        await queryClient.invalidateQueries({
          queryKey: ['workspace', nonprofitId, 'orgFeatureFlags'],
        });
        toast.success(
          saved.enabled
            ? 'Training consent turned on for this workspace.'
            : 'Training consent turned off. Any preference rows already collected for this workspace were removed.',
        );
      } catch (err) {
        console.error('Failed to save Phil training consent:', err);
        toast.error('Could not save training consent. The switch was not changed.');
      } finally {
        setSaving(false);
      }
    },
    [nonprofitId, saving, flags.loading, flags.error, enabled, queryClient, toast],
  );

  return { enabled, select, hasLoaded, loadError, saving };
}
