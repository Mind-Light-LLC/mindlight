import { isWithinUnitedStates } from '@lib/usGeoBounds';

/**
 * When true, discovery map feed includes nonprofits outside US bounding boxes.
 * Defaults to on; set `VITE_MAP_WORLDWIDE_NONPROFITS=false` to restrict to US bbox only.
 */
export function isMapWorldwideNonprofitsEnabled(): boolean {
  const raw = import.meta.env.VITE_MAP_WORLDWIDE_NONPROFITS;
  if (raw === 'false') return false;
  if (raw === 'true') return true;
  return true;
}

type MapFeedRow = {
  latitude?: number | null;
  longitude?: number | null;
  name?: string | null;
  status?: string | null;
};

/** Shared gate for list/map nonprofit rows (coordinates + optional US bounds). */
export function isValidMapNonprofitRow(item: MapFeedRow): boolean {
  const lat = item.latitude;
  const lng = item.longitude;
  if (lat == null || lng == null) return false;
  if (lat === 0 || lng === 0) return false;
  if (lat < -90 || lat > 90) return false;
  if (lng < -180 || lng > 180) return false;

  if (!isMapWorldwideNonprofitsEnabled() && !isWithinUnitedStates(lat, lng)) {
    return false;
  }

  if (!item.name || String(item.name).trim() === '') return false;
  if (item.status !== 'active') return false;

  return true;
}
