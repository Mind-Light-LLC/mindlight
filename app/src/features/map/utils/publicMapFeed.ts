import type { Json } from '@/types/supabase';
import type { PublicMapItemRow } from '@api/domains/publicMap';
import type { DiscoveryMapItemType, DiscoveryNonprofit } from '../types';
import { sanitizeMapLogoUrl } from '@hooks/nonprofitTransform';
import { isVerifiedNonprofitStatus } from '@/config/verifiedStatuses';

/**
 * Projection row -> DiscoveryNonprofit. This adapter reads NOTHING but the
 * `public_map_items` row itself: T0 presence and the whole T1 glance card
 * (name, category, city/state, verified, logo) come off the pin's own row,
 * with the glance fields in trigger-written `metadata` (migration
 * 20260812144736). There is no `nonprofits` join to fall back on, which is
 * the point — the thin contract holds server-side for every client.
 *
 * Rows synced before that migration is applied simply lack the new metadata
 * keys; every read below fails closed to null/false/absent rather than
 * guessing, so an un-backfilled row renders a category-fallback pin instead
 * of a wrong claim.
 */

const metaString = (value: Json | undefined): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

export function mapPublicMapRowToDiscovery(row: PublicMapItemRow): DiscoveryNonprofit {
  const metaRecord =
    row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, Json | undefined>)
      : {};

  // The sync functions write the ORG's category on nonprofit_hq and
  // nonprofit_location rows; event/campaign rows carry no category key and
  // resolve to the neutral fallback styling. (The old join-based rule read
  // the org row for non-HQ items; the metadata is now that same org value,
  // written server-side.)
  const category = metaString(metaRecord.category);
  const acceptsDonations = metaRecord.accepts_donations === true;
  const givingMethods = Array.isArray(metaRecord.giving_methods)
    ? metaRecord.giving_methods.filter((m): m is string => typeof m === 'string')
    : [];

  const displayName = row.title?.trim() || 'Community organization';
  const itemSummary = row.summary?.trim() || null;

  // Earned verification travels verbatim in `verification_status` (only
  // document_verified / fully_verified count, via the canonical helper).
  // The badge rule additionally honors the verified_partner PLAN (pinned
  // product rule) and the server-computed `verified` boolean the projection
  // carries for thin clients. Everything is strict — a truthy-but-not-true
  // value never grants a public trust mark.
  const verificationStatus = metaString(metaRecord.verification_status);
  const verified =
    isVerifiedNonprofitStatus(verificationStatus) ||
    metaRecord.plan_type === 'verified_partner' ||
    metaRecord.verified === true;

  const itemType = row.item_type as DiscoveryMapItemType;
  const liveCampaigns =
    itemType === 'campaign' ? [{ id: row.source_id, name: row.title ?? 'Campaign' }] : undefined;

  const lat = row.latitude;
  const lng = row.longitude;

  const city = metaString(metaRecord.city);
  const state = metaString(metaRecord.state);

  return {
    id: row.id,
    profileRouteNonprofitId: row.nonprofit_id,
    mapItemType: itemType,
    sourceId: row.source_id,
    name: displayName,
    category,
    description: itemSummary,
    city: city ?? undefined,
    state: state ?? undefined,
    country: metaString(metaRecord.country) ?? undefined,
    latitude: lat,
    longitude: lng,
    coordinates: [lat, lng],
    logo_url: sanitizeMapLogoUrl(metaRecord.logo_url) ?? undefined,
    logoUrl: sanitizeMapLogoUrl(metaRecord.logo_url) ?? undefined,
    is_verified: verified,
    isVerified: verified,
    verification_status: verificationStatus ?? undefined,
    // The projection's sort_priority IS its priority signal (1 for priority
    // HQs and primary locations, else 0).
    is_priority: row.sort_priority > 0,
    plan_type: metaString(metaRecord.plan_type) ?? undefined,
    quality_tier: metaString(metaRecord.quality_tier) ?? undefined,
    operating_scale: metaString(metaRecord.operating_scale) ?? undefined,
    estimated_budget_tier: metaString(metaRecord.estimated_budget_tier) ?? undefined,
    live_campaigns: liveCampaigns,
    accepts_donations: acceptsDonations,
    giving_methods: givingMethods,
    lastActivityAt: row.last_activity_at ?? null,
  };
}

export function mapPublicMapRowsToDiscovery(rows: PublicMapItemRow[]): DiscoveryNonprofit[] {
  return rows.map(mapPublicMapRowToDiscovery);
}
