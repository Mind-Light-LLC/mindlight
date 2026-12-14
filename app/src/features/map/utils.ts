import { isVerifiedNonprofitStatus } from '@config/verifiedStatuses';
import { isPartner } from '@utils/mapUtils';
import { isMindLightVideoPartner } from './constants/mindLightVideoPartners';
import type { DiscoveryNonprofit } from './types';

export const DEFAULT_DISCOVERY_CENTER: [number, number] = [-98.5795, 39.8283];

/** Placeholder pin art when a nonprofit has not uploaded a workspace logo yet. */
export const MIND_LIGHT_MARKER_LOGO = '/favicon.svg';

export function getDiscoveryProfileRouteId(nonprofit: DiscoveryNonprofit): string {
  return nonprofit.profileRouteNonprofitId ?? nonprofit.id;
}

export function getNonprofitLatLng(
  nonprofit: DiscoveryNonprofit,
): { lat: number; lng: number } | null {
  const lat = nonprofit.latitude ?? nonprofit.coordinates?.[0] ?? null;
  const lng = nonprofit.longitude ?? nonprofit.coordinates?.[1] ?? null;

  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lat === 0 || lng === 0) return null;

  return { lat, lng };
}

export function getNonprofitLogo(nonprofit: DiscoveryNonprofit): string | null {
  return nonprofit.logoUrl || nonprofit.logo_url || null;
}

export function hasDiscoveryLogo(nonprofit: DiscoveryNonprofit): boolean {
  return Boolean(getNonprofitLogo(nonprofit));
}

export { getNonprofitInitials } from './utils/markerAvatar';

export function getNonprofitVideoUrl(nonprofit: DiscoveryNonprofit): string | null {
  return nonprofit.videoUrl || nonprofit.video_url || null;
}

export function hasDiscoveryVideoStory(nonprofit: DiscoveryNonprofit): boolean {
  return Boolean(getNonprofitVideoUrl(nonprofit));
}

/** Curated Mind Light Films production partners — not every org with a video URL. */
export function isVideoPartner(nonprofit: DiscoveryNonprofit): boolean {
  return isMindLightVideoPartner(nonprofit);
}

/**
 * Who survives the sidebar's "Verified Only" preference.
 *
 * This is the FILTER's notion of verified, and it has always been broader than the
 * badge's: `isPartner` lets a partnership tier through on its own. `isNonprofitVerified`
 * below is the strict one, and it stays keyed solely on earned `verification_status`.
 * Do not merge the two; a filter that hides an org and a mark that vouches for one are
 * different promises.
 *
 * A Mind Light Films production partner is included on the same footing as any other
 * partner tier. We filmed them, so we have met the staff, stood in the building, and
 * watched the program run. That is a relationship the map should not drop when a donor
 * narrows to partners, and it is the only signal we hold that no import can fake.
 *
 * The reason this needs saying: partnership tier lives in `quality_tier` / `plan_type`,
 * which every video partner would have to be tagged with by hand, one row at a time,
 * and four of the five never were. Deriving it from the film roster instead means the
 * work itself carries the org, and nobody has to remember.
 */
export function isVerifiedPartner(nonprofit: DiscoveryNonprofit): boolean {
  return (
    Boolean(nonprofit.is_verified ?? nonprofit.isVerified) ||
    isPartner(nonprofit) ||
    isVideoPartner(nonprofit)
  );
}

/**
 * Strict transparency verification — the ONLY signal allowed to render a "Verified" mark on a
 * card. Keyed solely on the org's earned `verification_status`; never partner or plan status.
 * (Score-integrity non-negotiable: partnership must never present as verification.)
 */
export function isNonprofitVerified(nonprofit: DiscoveryNonprofit): boolean {
  return isVerifiedNonprofitStatus(nonprofit.verification_status);
}

export function getDiscoveryPartnerScore(nonprofit: DiscoveryNonprofit): number {
  let score = 0;
  if (nonprofit.quality_tier === 'founding_partner') score += 1000;
  if (isVideoPartner(nonprofit)) score += 700;
  if (nonprofit.is_priority) score += 500;
  if (isVerifiedPartner(nonprofit)) score += 250;
  if (hasDiscoveryVideoStory(nonprofit)) score += 200;
  return score;
}

/**
 * Which pins survive the tier cap.
 *
 * An uploaded org logo used to be the FIRST key here, ahead of partner score, and
 * it also carried +200 in the partner score and +120 in the geographic scope score.
 * That made the map self-limiting the moment we started onboarding at volume: a
 * bulk import arrives with no logos, sorts under the handful of orgs that have one,
 * and gets cut by the tier cap (100 global / 90 national / 70 regional / 55 local).
 * The org would be in the feed, counted in the sidebar, and invisible on the globe.
 *
 * Nothing is lost visually by dropping it. A logo-less pin already renders its
 * primary category icon in the category color (`mountMarkerAvatar` ->
 * `CATEGORY_ICON_NODES`, which covers every catalog category), and a logo URL that
 * fails to load falls back to the same face. There is no empty-pin case to protect
 * against, so pin selection is now about the organization rather than about whether
 * someone got around to uploading art.
 */
export function compareDiscoveryMarkerPriority(
  a: DiscoveryNonprofit,
  b: DiscoveryNonprofit,
): number {
  return getDiscoveryPartnerScore(b) - getDiscoveryPartnerScore(a);
}

/**
 * Phase 8 — "global rank" used to decide which nonprofits surface at the most zoomed-out
 * Global density tier. The intent is to favor partners and nonprofits whose work is
 * cross-regional or otherwise well-established, so the cosmic-stage globe and the Global
 * dial setting feel curated rather than crowded.
 */
export function getDiscoveryGlobalRank(nonprofit: DiscoveryNonprofit): number {
  let score = getDiscoveryPartnerScore(nonprofit);
  if (nonprofit.mapItemType === 'event') score -= 80;
  if (nonprofit.mapItemType === 'campaign') score -= 40;
  const text = getDiscoverySearchText(nonprofit);
  // Heuristic: hint that a nonprofit operates beyond a single locality.
  if (text.includes('international')) score += 220;
  if (text.includes('global')) score += 180;
  if (text.includes('national')) score += 140;
  if (text.includes('regional')) score += 80;
  // Description length is a (very rough) proxy for organizational maturity.
  if (nonprofit.description && nonprofit.description.length > 200) score += 40;
  return score;
}

export function getNonprofitPlace(nonprofit: DiscoveryNonprofit): string {
  const cityState = [nonprofit.city, nonprofit.state].filter(Boolean).join(', ');
  return cityState || nonprofit.location || nonprofit.address || 'Community organization';
}

export {
  getDiscoveryOrganizationType as getOrganizationType,
  resolveDiscoveryCategoryId as getPrimaryCategory,
} from './utils/discoveryFilters';

export function getDiscoverySearchText(nonprofit: DiscoveryNonprofit): string {
  const typeHint =
    nonprofit.mapItemType === 'event'
      ? 'event'
      : nonprofit.mapItemType === 'campaign'
        ? 'campaign'
        : nonprofit.mapItemType === 'nonprofit_hq'
          ? 'headquarters'
          : '';

  const tagsStr = Array.isArray(nonprofit.discovery_tags) ? nonprofit.discovery_tags.join(' ') : '';

  return [
    nonprofit.name,
    nonprofit.category,
    nonprofit.description,
    nonprofit.location,
    nonprofit.address,
    nonprofit.city,
    nonprofit.state,
    nonprofit.organization_type,
    nonprofit.tax_classification,
    nonprofit.ntee_code,
    nonprofit.ai_impact_summary,
    nonprofit.review,
    nonprofit.issue,
    nonprofit.solution,
    tagsStr,
    typeHint,
  ]
    .filter((val): val is string => Boolean(val))
    .join(' ')
    .toLowerCase();
}

/**
 * The video-partner rail: partners with coordinates, best first, capped at 12.
 *
 * Lifted out of `useDiscoveryMapModel` when adding the network layer pushed that
 * file past the 300-line soft target, whose own instruction at that threshold is
 * "split soon". This was the cleanest thing to move: it depends on nothing but
 * the feed, feeds nothing but its own rail, and sits next to the two helpers it
 * already used.
 */
export function selectVideoPartners(nonprofits: DiscoveryNonprofit[]): DiscoveryNonprofit[] {
  return nonprofits
    .filter((nonprofit) => getNonprofitLatLng(nonprofit))
    .filter(isVideoPartner)
    .sort((a, b) => getDiscoveryPartnerScore(b) - getDiscoveryPartnerScore(a))
    .slice(0, 12);
}
