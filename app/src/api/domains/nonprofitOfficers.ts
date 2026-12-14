import api from '../client';
import type { DiscoveredPerson } from './onboarding';

/**
 * Authoritative officer roster parsed from an org's IRS Form 990 / 990EZ Part
 * VII, ingested by the ingest-990-officers Edge function into
 * `public.nonprofit_990_officers`.
 *
 * Reads go through the table's RLS (org members only), so this returns rows only
 * for a signed-in member of the org. The pre-auth onboarding picker instead
 * receives these names/titles merged server-side by the onboarding-orchestrate
 * `discover-org` action (public officer list, no compensation).
 */
export type Nonprofit990Officer = {
  id: string;
  nonprofit_id: string;
  name: string;
  title: string;
  compensation: number | null;
  avg_hours_per_week: number | null;
  tax_year: number | null;
  source: string;
  created_at: string;
};

const OFFICER_COLUMNS =
  'id, nonprofit_id, name, title, compensation, avg_hours_per_week, tax_year, source, created_at';

export const nonprofitOfficersApi = {
  /**
   * List an org's authoritative 990 Part VII officers, highest reportable
   * compensation first. RLS-scoped to org members; returns an empty list when
   * the caller is not a member (or the Supabase client is unavailable).
   */
  list990Officers: async (
    nonprofitId: string,
  ): Promise<{ data: Nonprofit990Officer[]; error: unknown }> => {
    if (!api.supabase || !nonprofitId) return { data: [], error: null };
    const { data, error } = await api.supabase
      .from('nonprofit_990_officers')
      .select(OFFICER_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .order('compensation', { ascending: false, nullsFirst: false });
    return { data: (data as Nonprofit990Officer[] | null) ?? [], error };
  },

  /**
   * Convenience projection for staff pickers: the officer roster as
   * higher-trust `DiscoveredPerson`s (name + title, tagged `source: 'irs_990'`).
   */
  list990OfficersAsPeople: async (nonprofitId: string): Promise<DiscoveredPerson[]> => {
    const { data } = await nonprofitOfficersApi.list990Officers(nonprofitId);
    return data
      .filter((o) => o.name.trim().length > 0)
      .map((o) => ({ name: o.name, title: o.title, source: 'irs_990' as const }));
  },
};
