import api from '@api/client';
import { PUBLIC_MAP_COLUMNS } from './nonprofitPublicColumns';

/**
 * The PUBLIC MAP FEED half of the nonprofits domain.
 *
 * Split out of `nonprofits.ts` on 2026-08-20, when the repo-wide formatting pass
 * reflowed that file from 494 to 550 lines and pushed it to 321 effective, over the
 * 300 soft target. Nothing about its behavior changed; the line count did. The two
 * halves were already separate jobs, so the formatting pass only made an existing
 * seam expensive enough to act on.
 *
 * WHAT BELONGS HERE: the anonymous, unauthenticated map and homepage read. That is
 * the operating-scale tier types the globe streams by and the paged fetch itself. The
 * column allowlist is NOT here: `nonprofitPublicColumns.ts` owns it, extracted by a
 * peer cell the same day, and this file imports it. What stays in `nonprofits.ts` is everything an authenticated caller
 * does: list, get, update, resolve, and the count-only stats reads.
 *
 * `nonprofits.ts` RE-EXPORTS every name below, so no import path changed and no
 * consumer needed editing. The `@api` barrel, `useNonprofits`, the discovery profile
 * sheet and `nonprofits.publicColumns.test.ts` all keep working unmodified.
 *
 * Before adding a column to the feed, read `nonprofitPublicColumns.ts`. That query
 * used to be `select=*` and shipped all 177 columns of `public.nonprofits` to every
 * anonymous browser.
 */

/** Rows per Supabase page when streaming the map feed. */
export const NONPROFIT_MAP_PAGE_SIZE = 500;

export type OperatingScaleFilter = 'global' | 'national' | 'regional' | 'local';

// The column allowlist lives in `nonprofitPublicColumns.ts`, extracted on release by
// a peer cell the same day. Imported rather than duplicated: it is the anon read
// surface for `public.nonprofits`, and TWO copies of a security allowlist is how one
// of them quietly grows a column nobody reviewed.

export interface NonprofitMapPageFilters {
  /** Restrict results to rows whose `operating_scale` is one of these values. */
  operatingScales?: OperatingScaleFilter[];
  /** Also include rows where `operating_scale IS NULL`. Useful for the
   *  unclassified fallback bucket loaded with the local tier. */
  includeNullOperatingScale?: boolean;
}

/**
 * Fetch a single page of nonprofits with quality filters and optional
 * operating-scale tier filter. Active rows with lat/lng only.
 *
 * Tier filtering supports v6's tier-priority streaming (global → national →
 * regional → local) so the globe paints globally-scoped orgs before falling
 * through to lower tiers.
 */
export async function fetchNonprofitMapPage(
  from: number,
  pageSize = NONPROFIT_MAP_PAGE_SIZE,
  filters: NonprofitMapPageFilters = {},
) {
  const { operatingScales, includeNullOperatingScale } = filters;
  // The column list goes through `options.select`; ApiClient.query applies it to
  // the builder BEFORE calling this callback, so a second .select() here would
  // chain a duplicate rather than replace the default '*'.
  // The projection view, not the base table: a signed-in visitor's base-table read
  // is narrowed to their own orgs and would draw an almost empty map.
  const { data, error } = await api.query(
    'nonprofits_public',
    (q: any) => {
      let chain = q.eq('status', 'active').not('latitude', 'is', null).not('longitude', 'is', null);

      if (operatingScales?.length && includeNullOperatingScale) {
        // Combine "scale in (...)" with "scale IS NULL" via Supabase's or().
        const scaleClauses = operatingScales.map((s) => `operating_scale.eq.${s}`).join(',');
        chain = chain.or(`${scaleClauses},operating_scale.is.null`);
      } else if (operatingScales?.length) {
        chain = chain.in('operating_scale', operatingScales);
      } else if (includeNullOperatingScale) {
        chain = chain.is('operating_scale', null);
      }

      return chain
        .order('is_priority', { ascending: false })
        .order('quality_score', { ascending: false })
        .order('name', { ascending: true })
        .range(from, from + pageSize - 1);
    },
    { select: PUBLIC_MAP_COLUMNS },
  );

  if (error) throw error;
  return data;
}
