/**
 * frameOrgPoints — the camera that opens on one organization's own footprint.
 *
 * Two different truths decide the frame, and conflating them is what made a
 * globally operating charity open at street zoom over its single recorded head
 * office, reading as "this is a Pasadena organization":
 *
 * - **Where the pins actually are.** The bounding box of every recorded place.
 *   This is the truth about what has been mapped so far.
 * - **How far the organization says it works.** `nonprofits.operating_scale`.
 *   This is the truth about its reach whether or not it has recorded a pin in
 *   every country it operates in, and most orgs never will.
 *
 * So the declared scale sets a CEILING on zoom, never a floor. An org that has
 * mapped forty sites is framed on the forty sites, because a measured footprint
 * is more specific than a label it picked in onboarding. An org that has mapped
 * one is opened no tighter than its declared reach allows, so the globe says
 * "national" for a national charity instead of "one building in Pasadena".
 *
 * The ceilings are `ZOOM_FOR_TIER`, the same camera presets the donor map flies
 * to for each density tier, so the two surfaces agree about what "national"
 * looks like. Note this is a camera hint only: `operating_scale` remains a
 * ranking weight and never a visibility gate, per the Discovery Map rules.
 */
import { ZOOM_FOR_TIER } from './discoveryMapManifest';
import { getExplicitOperatingScale } from './discoveryGeographicScope';

export interface OrgFramePoint {
  pin: {
    longitude?: number | null;
    latitude?: number | null;
  };
}

export interface OrgFrame {
  center: [number, number];
  zoom: number;
}

export interface FrameOrgPointsOptions {
  /** `nonprofits.operating_scale`. Unset or unrecognised means no ceiling. */
  operatingScale?: string | null;
}

/** Longitude wrapped back into [-180, 180). */
function normalizeLng(lng: number): number {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

/**
 * Centre and width of the SHORT way around the globe through every longitude.
 *
 * A plain min/max is wrong across the antimeridian: sites in Tokyo (139) and
 * Los Angeles (-118) have a min/max centre of 10.5 degrees, which is Algeria,
 * framed 257 degrees wide. The pins occupy everything the widest empty gap does
 * not, so finding that gap and taking its complement gives the real span, and
 * the same arithmetic degrades to the plain answer when no wrap is involved.
 */
function longitudeSpan(lngs: number[]): { center: number; spread: number } {
  const sorted = [...lngs].sort((a, b) => a - b);
  // Seed with the gap that wraps the antimeridian: last point round to first.
  let widestGap = sorted[0] + 360 - sorted[sorted.length - 1];
  let gapEnd = sorted[0];
  for (let i = 1; i < sorted.length; i += 1) {
    const gap = sorted[i] - sorted[i - 1];
    if (gap > widestGap) {
      widestGap = gap;
      gapEnd = sorted[i];
    }
  }
  const spread = 360 - widestGap;
  return { center: normalizeLng(gapEnd + spread / 2), spread };
}

/** Degrees of spread to a zoom that keeps the whole footprint in frame. */
export function zoomForSpread(spread: number): number {
  if (spread < 0.02) return 12.5;
  if (spread < 0.1) return 10.75;
  if (spread < 0.5) return 8.5;
  if (spread < 2) return 6.5;
  if (spread < 8) return 4.8;
  if (spread < 30) return 3.4;
  return 1.8;
}

/**
 * The furthest IN the camera may open for an organization that says it works at
 * this scale. Null when the scale is unset or unrecognised, which leaves the
 * recorded pins entirely in charge.
 */
export function zoomCeilingForScale(operatingScale: string | null | undefined): number | null {
  const scale = getExplicitOperatingScale({ operating_scale: operatingScale ?? undefined });
  return scale ? ZOOM_FOR_TIER[scale] : null;
}

/**
 * Camera target that frames every pin, held out to the org's declared reach.
 * Returns null when there is nothing to frame, which the caller reads as "leave
 * the globe where it is".
 */
export function frameOrgPoints(
  points: readonly OrgFramePoint[],
  options: FrameOrgPointsOptions = {},
): OrgFrame | null {
  const coords = points
    .map((p) => [p.pin.longitude ?? null, p.pin.latitude ?? null] as [number | null, number | null])
    .filter((c): c is [number, number] => typeof c[0] === 'number' && typeof c[1] === 'number');
  if (coords.length === 0) return null;

  const lats = coords.map((c) => c[1]);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const { center: centerLng, spread: lngSpread } = longitudeSpan(coords.map((c) => c[0]));

  const spread = Math.max(lngSpread, maxLat - minLat);
  const ceiling = zoomCeilingForScale(options.operatingScale);
  const fitted = zoomForSpread(spread);

  return {
    center: [centerLng, (minLat + maxLat) / 2],
    zoom: ceiling === null ? fitted : Math.min(fitted, ceiling),
  };
}
