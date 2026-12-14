import api from '@api/client';
import type { Json } from '@/types/supabase';

export type PublicMapItemType = 'nonprofit_hq' | 'event' | 'campaign' | 'nonprofit_location';

/**
 * Embedded read-model row from `nonprofit_trust_signals`. The map feed no
 * longer joins it (see MAP_ITEM_COLUMNS below); the type survives for the
 * trust panel, which receives these fields from its own query.
 */
export type NonprofitTrustSignalsEmbed = {
  trust_tier: number;
  facets: Json;
  computed_at: string;
  ein_norm: string;
};

/**
 * One thin projection row. This is the ENTIRE payload the public giving map
 * receives per pin: T0 presence (coords) and the T1 glance card (name,
 * category, city/state, verified, logo) are served from this row alone, with
 * zero follow-up requests. T2 profile detail loads only on click, through the
 * existing lazy profile flow keyed by `nonprofit_id`.
 *
 * The glance fields ride in `metadata`, written server-side by the
 * `public_map_items_sync_from_*` trigger functions (extended by migration
 * 20260812144736_public_map_items_glance_metadata). The contract lives in the
 * projection, not in client discipline, so iPhone/wearable clients get the
 * same guarantee.
 */
export type PublicMapItemRow = {
  id: string;
  nonprofit_id: string;
  item_type: string;
  source_id: string;
  latitude: number;
  longitude: number;
  title: string | null;
  summary: string | null;
  sort_priority: number;
  metadata: Json;
  last_activity_at: string | null;
};

/**
 * Projection columns only — deliberately NO `nonprofits (...)` embed. The
 * previous select joined 24 columns of `public.nonprofits` (plus trust
 * signals) onto every row, which meant the "thin feed" still shipped full
 * nonprofit rows to anonymous browsers and the glance card depended on the
 * join being present. Everything the pin, hover card, tier ranking, and
 * giving signal need is in the projection row itself.
 */
const MAP_ITEM_COLUMNS = [
  'id',
  'nonprofit_id',
  'item_type',
  'source_id',
  'latitude',
  'longitude',
  'title',
  'summary',
  'sort_priority',
  'metadata',
  'last_activity_at',
].join(', ');

export const publicMapApi = {
  /**
   * The org's own HQ presence row, for the workspace verification surface.
   * Read-only; returns null when no row is visible to the caller, which the
   * surface presents as "no published map presence".
   */
  getPublicMapItemForNonprofit: async (
    nonprofitId: string,
  ): Promise<{ data: { is_published: boolean } | null; error: Error | null }> => {
    const r = await api.query('public_map_items', (q) =>
      q
        .select('is_published')
        .eq('nonprofit_id', nonprofitId)
        .eq('item_type', 'nonprofit_hq')
        .limit(1),
    );
    const rows = r.data as Array<{ is_published: boolean }> | null | undefined;
    return {
      data: Array.isArray(rows) && rows[0] ? { is_published: rows[0].is_published } : null,
      error: r.error as Error | null,
    };
  },

  setMapPresencePublished: async (
    nonprofitId: string,
    published: boolean,
  ): Promise<{ error: Error | null }> => {
    try {
      const { error } = await api.updateWhere(
        'public_map_items',
        { nonprofit_id: nonprofitId, item_type: 'nonprofit_hq' },
        { is_published: published },
      );
      return { error: error as Error | null };
    } catch (e) {
      return { error: e instanceof Error ? e : new Error(String(e)) };
    }
  },

  listItems: (opts?: { itemTypes?: PublicMapItemType[] }) =>
    api.query('public_map_items', (q) => {
      const chain = q as {
        select: (s: string) => typeof chain;
        eq: (c: string, v: unknown) => typeof chain;
        in: (c: string, v: string[]) => typeof chain;
        order: (c: string, o: { ascending: boolean }) => typeof chain;
        limit: (n: number) => typeof chain;
      };
      let query = chain.select(MAP_ITEM_COLUMNS).eq('is_published', true);
      if (opts?.itemTypes?.length) {
        query = query.in('item_type', opts.itemTypes);
      }
      return query
        .order('sort_priority', { ascending: false })
        .order('updated_at', { ascending: false })
        .limit(2000);
    }),
};
