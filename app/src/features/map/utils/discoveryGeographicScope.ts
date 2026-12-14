import { isMapWorldwideNonprofitsEnabled } from '@lib/mapNonprofitFeed';
import { isWithinUnitedStates } from '@lib/usGeoBounds';
import { inferOperatingScale } from '@utils/operatingScale';
import type { DiscoveryDensityTier, DiscoveryNonprofit } from '../types';
import {
  compareDiscoveryMarkerPriority,
  getDiscoveryGlobalRank,
  getDiscoveryPartnerScore,
  getNonprofitLatLng,
} from '../utils';
import { LOCAL_RADIUS_KM, STATE_RADIUS_KM } from './discoveryMapManifest';

/** Matches `nonprofits.operating_scale` CHECK constraint. */
export type DiscoveryOperatingScale = 'local' | 'regional' | 'national' | 'global';

const SCALE_VALUES = new Set<DiscoveryOperatingScale>(['local', 'regional', 'national', 'global']);

/** Which operating scales surface at each zoom dial tier. */
export const OPERATING_SCALES_BY_TIER: Record<DiscoveryDensityTier, DiscoveryOperatingScale[]> = {
  global: ['global'],
  national: ['national', 'global'],
  regional: ['regional', 'national'],
  local: ['local', 'regional'],
};

export type DiscoveryGeoContext = {
  coords: [number, number] | null;
};

/**
 * Map pipeline: only explicit DB `operating_scale`.
 *
 * Takes the one field it reads rather than a whole `DiscoveryNonprofit`, so a
 * caller holding a bare scale string (the workspace camera in
 * `frameOrgPoints`) reuses this normalization instead of copying the
 * `international -> global` rule into a second place where it can drift.
 */
export function getExplicitOperatingScale(
  nonprofit: Pick<DiscoveryNonprofit, 'operating_scale'>,
): DiscoveryOperatingScale | null {
  const raw = nonprofit.operating_scale?.toLowerCase().trim();
  if (raw === 'international') return 'global';
  if (raw && SCALE_VALUES.has(raw as DiscoveryOperatingScale)) {
    return raw as DiscoveryOperatingScale;
  }
  return null;
}

function normalizeCountryCode(raw: string | null | undefined): string | null {
  const c = (raw || '').trim().toUpperCase();
  if (!c) return null;
  if (c === 'US' || c === 'USA' || c === 'UNITED STATES' || c === 'UNITED STATES OF AMERICA') {
    return 'US';
  }
  if (c.length === 2) return c;
  if (c === 'CANADA') return 'CA';
  if (c === 'UNITED KINGDOM' || c === 'GREAT BRITAIN') return 'GB';
  return c.slice(0, 2);
}

function isNonUsHeadquarters(nonprofit: DiscoveryNonprofit): boolean {
  const code = normalizeCountryCode(nonprofit.country);
  if (code) return code !== 'US';

  const coords = getNonprofitLatLng(nonprofit);
  if (!coords) return false;
  return !isWithinUnitedStates(coords.lat, coords.lng);
}

function normalizeInferredScale(value: string): DiscoveryOperatingScale | null {
  if (value === 'global' || value === 'national' || value === 'regional' || value === 'local') {
    return value;
  }
  return null;
}

/**
 * Operating scale for map tier filters — explicit DB value first; when worldwide
 * mode is on, non-US HQ defaults to global and US rows may use inference.
 */
export function resolveMapOperatingScale(
  nonprofit: DiscoveryNonprofit,
): DiscoveryOperatingScale | null {
  const explicit = getExplicitOperatingScale(nonprofit);
  if (explicit) return explicit;

  if (!isMapWorldwideNonprofitsEnabled()) return null;

  if (isNonUsHeadquarters(nonprofit)) return 'global';

  return normalizeInferredScale(inferOperatingScale(nonprofit));
}

export function isOperatingScaleVisibleAtTier(
  scale: DiscoveryOperatingScale,
  tier: DiscoveryDensityTier,
): boolean {
  return OPERATING_SCALES_BY_TIER[tier].includes(scale);
}

export function haversineDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function viewerPoint(geo: DiscoveryGeoContext | undefined): { lat: number; lng: number } | null {
  if (!geo?.coords) return null;
  return { lat: geo.coords[1], lng: geo.coords[0] };
}

export function isWithinTierRadius(
  nonprofit: DiscoveryNonprofit,
  tier: DiscoveryDensityTier,
  geo: DiscoveryGeoContext | undefined,
): boolean {
  const coords = getNonprofitLatLng(nonprofit);
  if (!coords) return false;

  const viewer = viewerPoint(geo);
  if (!viewer) return true;

  if (tier === 'local') {
    return haversineDistanceKm(viewer, coords) <= LOCAL_RADIUS_KM;
  }
  if (tier === 'regional') {
    return haversineDistanceKm(viewer, coords) <= STATE_RADIUS_KM;
  }
  return true;
}

export function getDiscoveryTierPriorityScore(
  nonprofit: DiscoveryNonprofit,
  tier: DiscoveryDensityTier,
  geo: DiscoveryGeoContext | undefined,
): number {
  // No logo bonus here. See compareDiscoveryMarkerPriority in ../utils.ts: an
  // uploaded logo is not a property of the organization, and weighting it made
  // every bulk-onboarded org lose its slot to the few that had art.
  let score = getDiscoveryPartnerScore(nonprofit);

  const scale = resolveMapOperatingScale(nonprofit);
  if (scale === 'global' && tier === 'global') score += 600;
  if (scale === 'national' && tier === 'national') score += 450;
  if (scale === 'regional' && tier === 'regional') score += 400;
  if (scale === 'local' && tier === 'local') score += 550;

  const viewer = viewerPoint(geo);
  const coords = getNonprofitLatLng(nonprofit);
  if (viewer && coords && (tier === 'local' || tier === 'regional')) {
    const km = haversineDistanceKm(viewer, coords);
    score += Math.max(0, 320 - km * 1.4);
  }

  if (tier === 'global') score += getDiscoveryGlobalRank(nonprofit) * 0.35;
  return score;
}

export function compareDiscoveryTierPriority(
  a: DiscoveryNonprofit,
  b: DiscoveryNonprofit,
  tier: DiscoveryDensityTier,
  geo: DiscoveryGeoContext | undefined,
): number {
  const tierDelta =
    getDiscoveryTierPriorityScore(b, tier, geo) - getDiscoveryTierPriorityScore(a, tier, geo);
  if (tierDelta !== 0) return tierDelta;
  return compareDiscoveryMarkerPriority(a, b);
}

export function filterNonprofitsForDensityTier(
  nonprofits: DiscoveryNonprofit[],
  tier: DiscoveryDensityTier,
  geo?: DiscoveryGeoContext,
): DiscoveryNonprofit[] {
  return nonprofits.filter((nonprofit) => {
    if (nonprofit.ownWorkspacePin) return isWithinTierRadius(nonprofit, tier, geo);
    const scale = isMapWorldwideNonprofitsEnabled()
      ? resolveMapOperatingScale(nonprofit)
      : getExplicitOperatingScale(nonprofit);
    if (!scale || !isOperatingScaleVisibleAtTier(scale, tier)) return false;
    return isWithinTierRadius(nonprofit, tier, geo);
  });
}

export function matchesTierScaleFilter(
  nonprofit: DiscoveryNonprofit,
  tier: DiscoveryDensityTier,
): boolean {
  // An org's own places on its own workspace map are never tier-gated; see the
  // `ownWorkspacePin` contract note in ../types.ts.
  if (nonprofit.ownWorkspacePin) return true;
  const scale = isMapWorldwideNonprofitsEnabled()
    ? resolveMapOperatingScale(nonprofit)
    : getExplicitOperatingScale(nonprofit);
  return Boolean(scale && isOperatingScaleVisibleAtTier(scale, tier));
}

export function sortNonprofitsForDensityTier(
  nonprofits: DiscoveryNonprofit[],
  tier: DiscoveryDensityTier,
  geo?: DiscoveryGeoContext,
): DiscoveryNonprofit[] {
  return [...nonprofits].sort((a, b) => compareDiscoveryTierPriority(a, b, tier, geo));
}

type MapBoundsLike = {
  contains: (lngLat: [number, number]) => boolean;
};

/** Nonprofits whose coordinates fall inside the current map window. */
export function filterNonprofitsInMapBounds(
  nonprofits: DiscoveryNonprofit[],
  bounds: MapBoundsLike,
  selectedId?: string | null,
): DiscoveryNonprofit[] {
  return nonprofits.filter((nonprofit) => {
    if (selectedId && nonprofit.id === selectedId) return true;
    const coords = getNonprofitLatLng(nonprofit);
    if (!coords) return false;
    return bounds.contains([coords.lng, coords.lat]);
  });
}
