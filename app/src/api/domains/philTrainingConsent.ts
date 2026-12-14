/**
 * Leadership write for Phil training consent.
 *
 * SOURCE OF TRUTH. `public.org_feature_flags` key `phil.training_consent`.
 * A missing row is off. The Settings control, the preference miners, and
 * `captureTrainingTrace` all read that flag. This module only writes it,
 * through `set_phil_training_consent`, which also deletes `phil_preferences`
 * for the organization when the flag is turned off.
 *
 * The read path is `useOrgFeatureFlag('phil.training_consent')`. Do not also
 * store the bit in `nonprofits.team_settings`.
 */

import api from '@api/client';

export const PHIL_TRAINING_CONSENT_FLAG = 'phil.training_consent';

export interface PhilTrainingConsentWrite {
  enabled: boolean;
  preferencesDeleted: number;
}

/** The jsonb `set_phil_training_consent` returns. Anything else is a failed write. */
export function parsePhilTrainingConsentWrite(data: unknown): PhilTrainingConsentWrite {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Error('Training consent did not return a result.');
  }
  const row = data as Record<string, unknown>;
  if (typeof row.enabled !== 'boolean') {
    throw new Error('Training consent did not return an enabled flag.');
  }
  const deleted = row.preferences_deleted;
  const preferencesDeleted = typeof deleted === 'number' && Number.isFinite(deleted) ? deleted : 0;
  return { enabled: row.enabled, preferencesDeleted };
}

/**
 * Persist the flag. Throws when the write does not land, including when the
 * caller is not leadership. Turning it off deletes collected preference rows
 * inside the same database function.
 */
export async function savePhilTrainingConsent(
  nonprofitId: string,
  enabled: boolean,
): Promise<PhilTrainingConsentWrite> {
  if (!nonprofitId) {
    throw new Error('A workspace id is required to save training consent.');
  }
  if (typeof enabled !== 'boolean') {
    throw new Error('Training consent must be on or off.');
  }

  const result = (await api.rpc('set_phil_training_consent', {
    p_nonprofit_id: nonprofitId,
    p_enabled: enabled,
  })) as { data: unknown; error: unknown };

  if (result.error) {
    const message =
      result.error instanceof Error ? result.error.message : 'Could not save training consent.';
    throw new Error(message);
  }
  return parsePhilTrainingConsentWrite(result.data);
}
