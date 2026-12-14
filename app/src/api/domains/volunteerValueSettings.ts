import api from '@api/client';

/**
 * Volunteer value settings: how an org prices a volunteer hour (national
 * figure, a state figure, or its own rate) for the impact numbers the
 * Volunteers workspace shows.
 *
 * One row per org: the live unique index is
 * `volunteer_value_settings_nonprofit_id_key` (introspected 2026-09-03), so
 * `save` is an upsert on `nonprofit_id`. Both calls resolve with
 * `{ data, error }` and never throw. Every caller reads `error`: until
 * 2026-09-03 the calculator awaited the raw upsert without reading its result,
 * so a write RLS refused still lit "Saved!" and the settings quietly stayed at
 * whatever the database held.
 */

export type VolunteerValueMethod = 'national' | 'state' | 'custom';

export interface VolunteerValueSettingsRow {
  id: string;
  nonprofit_id: string;
  calculation_method: VolunteerValueMethod | null;
  national_rate: number | null;
  state_rate: number | null;
  custom_rate: number | null;
  state_code: string | null;
  role_rates: Record<string, number> | null;
  notes: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

export interface VolunteerValueSettingsInput {
  calculation_method: VolunteerValueMethod | string;
  national_rate: number;
  state_rate: number | null;
  state_code: string;
  custom_rate: number | null;
  role_rates: Record<string, number>;
}

export const volunteerValueSettingsApi = {
  /** The org's row, or `data: null` when it has never saved one. */
  get: async (
    nonprofitId: string,
  ): Promise<{ data: VolunteerValueSettingsRow | null; error: unknown }> => {
    const { data, error } = await api.query('volunteer_value_settings', (q) =>
      q.eq('nonprofit_id', nonprofitId).limit(1),
    );
    const row = (data as VolunteerValueSettingsRow[] | null)?.[0] ?? null;
    return { data: row, error };
  },

  /** Upsert the org's row. Resolves `{ data, error }`; read `error`. */
  save: (
    nonprofitId: string,
    input: VolunteerValueSettingsInput,
  ): Promise<{ data: VolunteerValueSettingsRow | null; error: unknown }> =>
    api.upsert(
      'volunteer_value_settings',
      { nonprofit_id: nonprofitId, ...input, updated_at: new Date().toISOString() },
      { onConflict: 'nonprofit_id' },
    ),
};
