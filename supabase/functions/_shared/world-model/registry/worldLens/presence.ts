/**
 * Who works in a country, from the public directory the visitor map renders.
 *
 * `nonprofits.country` holds ISO alpha-2 on production (read 2026-10-12: US,
 * CA, GB), so a country Place is matched on its alpha-2 first; alpha-3 and the
 * English name are accepted too because the column has been written by hand.
 * Only ACTIVE, not-hidden rows are read, the same publication rule the
 * anonymous policy enforces on the base table, so a service-role read here
 * can never show more than the map does.
 *
 * Level 0 only. The row carries a country and a point, never an admin unit, so
 * for a p-code this reader has nothing honest to say and returns nothing. Each
 * organization is drawn as one pin at its coordinates, or not drawn at all;
 * there is no footprint here because nobody declared one. Declared service
 * areas arrive with their own table and reader in a later cell and are listed
 * ahead of these.
 *
 * No `any`. No em dashes.
 */

import type { OrgPresenceSource, WorkingOrg } from './sources.ts';

const COLUMNS =
  'id,name,category,city,state,country,latitude,longitude,verification_status,status,is_hidden';

export const NONPROFITS_BY_COUNTRY: OrgPresenceSource = {
  async whoWorksHere({ place, cause, limit }, ctx) {
    if (place.adminLevel !== 0) return [];
    const spellings = [place.alpha2 ?? null, place.id, place.name].filter(
      (s): s is string => typeof s === 'string' && s.length > 0,
    );
    let query = ctx.db
      .from('nonprofits')
      .select(COLUMNS)
      .in('country', spellings)
      .eq('status', 'active')
      // Hidden rows carry true; null and false are both visible. Pull a few extra
      // and drop the hidden ones below, because `neq` would also drop nulls.
      .limit(limit * 2);
    if (cause) query = query.eq('category', cause);
    const { data, error } = await query;
    if (error) throw new Error('Could not read organizations for this place.');
    const rows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
    return rows
      .filter((row) => row.is_hidden !== true)
      .slice(0, limit)
      .map((row): WorkingOrg => {
        const lat = typeof row.latitude === 'number' ? row.latitude : null;
        const lng = typeof row.longitude === 'number' ? row.longitude : null;
        return {
          nonprofitId: String(row.id ?? ''),
          name: (row.name as string | null) ?? 'Unnamed organization',
          category: (row.category as string | null) ?? null,
          city: (row.city as string | null) ?? null,
          state: (row.state as string | null) ?? null,
          verificationStatus: (row.verification_status as string | null) ?? null,
          geometry:
            lat !== null && lng !== null ? { kind: 'pin', latitude: lat, longitude: lng } : null,
          basis: 'located',
        };
      });
  },
};
