/**
 * nonprofit_locations — an organization's chapters, branches, and program sites.
 *
 * The table has existed since migration 20260605054222 and already projects
 * published rows into `public_map_items` (item_type `nonprofit_location`), but
 * nothing in the app read or wrote it. This domain is that missing read/write
 * path, used by the workspace Giving Map tab so an org with work in several
 * places can put every one of them on the globe.
 *
 * RLS does the access work: org members with `feature:impact_crm` see and edit
 * all rows including drafts; anon sees only published + active. We never filter
 * by tenant in the client as a security measure, only to keep payloads small.
 */
import api from '@api/client';

export type NonprofitLocationType = 'hq' | 'chapter' | 'branch' | 'program_site' | 'service_area';

export type NonprofitLocationRow = {
  id: string;
  nonprofit_id: string;
  linked_program_id: string | null;
  label: string | null;
  location_type: string;
  latitude: number | null;
  longitude: number | null;
  address_line: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  is_primary: boolean;
  is_published: boolean;
  status: string;
  verification_status: string | null;
  geocode_precision: string | null;
  geocode_source: string | null;
  updated_at?: string | null;
};

/** Fields a workspace editor may write. Geocode provenance is set alongside coords. */
export type NonprofitLocationInput = {
  label?: string | null;
  location_type?: NonprofitLocationType;
  linked_program_id?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  address_line?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
  is_published?: boolean;
  geocode_precision?: string | null;
  geocode_source?: string | null;
  geocoded_at?: string | null;
};

const LOCATION_COLUMNS =
  'id, nonprofit_id, linked_program_id, label, location_type, latitude, longitude, address_line, city, state, postal_code, country, is_primary, is_published, status, verification_status, geocode_precision, geocode_source, updated_at';

type QueryChain = {
  select: (s: string) => QueryChain;
  eq: (c: string, v: unknown) => QueryChain;
  is: (c: string, v: unknown) => QueryChain;
  order: (c: string, o: { ascending: boolean }) => QueryChain;
  limit: (n: number) => QueryChain;
};

export const nonprofitLocationsApi = {
  /**
   * Every live location for one org, primary first. Drafts are included for
   * members (RLS decides); a viewer without the capability simply gets the
   * published subset, which is the honest answer rather than an error.
   */
  list: async (
    nonprofitId: string,
  ): Promise<{ data: NonprofitLocationRow[]; error: Error | null }> => {
    const res = await api.query('nonprofit_locations', (q) => {
      const chain = q as QueryChain;
      return chain
        .select(LOCATION_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .order('is_primary', { ascending: false })
        .order('label', { ascending: true })
        .limit(200);
    });
    return {
      data: (res.data as NonprofitLocationRow[] | null) ?? [],
      error: (res.error as Error | null) ?? null,
    };
  },

  create: (nonprofitId: string, input: NonprofitLocationInput) =>
    api.create('nonprofit_locations', {
      nonprofit_id: nonprofitId,
      location_type: input.location_type ?? 'program_site',
      status: 'active',
      country: input.country ?? 'US',
      ...input,
    }),

  update: (locationId: string, input: NonprofitLocationInput) =>
    api.update('nonprofit_locations', locationId, input),

  /**
   * Soft delete. `deleted_at` drops the row out of `list` and the sync trigger
   * removes its public map pin, so the projection stays truthful without
   * destroying the record.
   */
  remove: (locationId: string) =>
    api.update('nonprofit_locations', locationId, {
      deleted_at: new Date().toISOString(),
      is_published: false,
    }),

  setPublished: (locationId: string, published: boolean) =>
    api.update('nonprofit_locations', locationId, { is_published: published }),
};
