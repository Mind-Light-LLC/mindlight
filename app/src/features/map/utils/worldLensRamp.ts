/**
 * World Lens ramp: the pure half of the country fill.
 *
 * One reading per place (the latest year), bucketed onto the four-step ramp,
 * and the Mapbox expressions the layer hook hands to the style. The only
 * arithmetic is the literacy lens's 100 minus the published share. A place
 * with no row stays transparent and hatched; there is no zero meaning unknown.
 */

import type { WorldLensIndicatorRow } from './worldLensRead';
import type { WorldLensOption } from './worldLensCatalog';

/** Light to dark: the problem grows as the fill deepens. */
export const WORLD_LENS_RAMP = ['#38bdf8', '#0ea5e9', '#0284c7', '#075985'] as const;

export const WORLD_LENS_TRANSPARENT = 'rgba(0, 0, 0, 0)';

/** A Mapbox expression: an operator followed by its operands. */
export type WorldLensExpression = [string, ...unknown[]];

export type WorldLensReading = {
  placeId: string;
  /** The value the ramp and the tiles print (inverted for the literacy lens). */
  value: number;
  /** The publisher's own number, untouched. */
  publishedValue: number;
  year: number;
  source: string;
  seriesCode: string;
  sourceUrl: string;
  rowRef: string;
  fetchedAt: string;
};

export type WorldLensReadings = ReadonlyMap<string, WorldLensReading>;

export const EMPTY_WORLD_LENS_READINGS: WorldLensReadings = new Map();

export type WorldLensRampStop = { label: string; color: string; min: number };

/**
 * "Nearly all" is the top of a share ramp; a per-woman ramp reads in births.
 * `min` is inclusive, and the first stop catches everything below the second.
 */
export function worldLensRampStops(option: WorldLensOption): WorldLensRampStop[] {
  if (option.unit === 'per_woman') {
    return [
      { label: 'Under 2', color: WORLD_LENS_RAMP[0], min: Number.NEGATIVE_INFINITY },
      { label: '2 to 3', color: WORLD_LENS_RAMP[1], min: 2 },
      { label: '3 to 5', color: WORLD_LENS_RAMP[2], min: 3 },
      { label: '5 or more', color: WORLD_LENS_RAMP[3], min: 5 },
    ];
  }
  // A lens where higher is better (girls finishing primary school) reads the
  // ramp the other way: a low share is the deep fill, because that is the gap.
  const colors = option.higherIsBetter ? [...WORLD_LENS_RAMP].reverse() : [...WORLD_LENS_RAMP];
  return [
    { label: 'Under 40%', color: colors[0], min: Number.NEGATIVE_INFINITY },
    { label: '40 to 60%', color: colors[1], min: 40 },
    { label: '60 to 80%', color: colors[2], min: 60 },
    { label: 'Nearly all', color: colors[3], min: 80 },
  ];
}

export function worldLensRampColor(value: number, option: WorldLensOption): string {
  const stops = worldLensRampStops(option);
  let color = stops[0].color;
  for (const stop of stops) if (value >= stop.min) color = stop.color;
  return color;
}

function displayValue(row: WorldLensIndicatorRow, option: WorldLensOption): number {
  return option.invertPercent ? Math.max(0, Math.min(100, 100 - row.value)) : row.value;
}

/**
 * The latest year per place. The verb already answers one row per place, but
 * this does not rely on it. `asOf` is when the Edge side answered, which the
 * legend prints as the read time.
 */
export function latestWorldLensReadings(
  rows: readonly WorldLensIndicatorRow[],
  option: WorldLensOption,
  asOf: string | null = null,
): WorldLensReadings {
  const out = new Map<string, WorldLensReading>();
  for (const row of rows) {
    if (!Number.isFinite(row.value) || !Number.isInteger(row.year)) continue;
    const current = out.get(row.placeId);
    if (current && current.year >= row.year) continue;
    out.set(row.placeId, {
      placeId: row.placeId,
      value: displayValue(row, option),
      publishedValue: row.value,
      year: row.year,
      source: row.source,
      seriesCode: row.seriesCode,
      sourceUrl: row.sourceUrl,
      rowRef: row.rowRef,
      fetchedAt: asOf ?? '',
    });
  }
  return out;
}

/** `worldview` is "all" or a comma list such as "US,JP"; the product shows the US view. */
export const WORLD_LENS_WORLDVIEW_FILTER: WorldLensExpression = [
  'any',
  ['==', ['get', 'worldview'], 'all'],
  ['in', 'US', ['get', 'worldview']],
];

/** `['match', iso3, code, color, ..., transparent]`; a `match` needs one pair, so empty is the literal. */
export function worldLensFillColorExpression(
  readings: WorldLensReadings,
  option: WorldLensOption,
): WorldLensExpression | string {
  const pairs: unknown[] = [];
  for (const reading of readings.values()) {
    pairs.push(reading.placeId, worldLensRampColor(reading.value, option));
  }
  if (pairs.length === 0) return WORLD_LENS_TRANSPARENT;
  return ['match', ['get', 'iso_3166_1_alpha_3'], ...pairs, WORLD_LENS_TRANSPARENT];
}

/** The hatch goes on every shown polygon whose country has no reading. */
export function worldLensNoDataFilter(readings: WorldLensReadings): WorldLensExpression {
  const withData = Array.from(readings.keys());
  if (withData.length === 0) return WORLD_LENS_WORLDVIEW_FILTER;
  return [
    'all',
    WORLD_LENS_WORLDVIEW_FILTER,
    ['!', ['in', ['get', 'iso_3166_1_alpha_3'], ['literal', withData]]],
  ];
}

export type WorldLensSummary = {
  count: number;
  /** The newest year any place reports, null with no readings. */
  latestYear: number | null;
  /** When the Edge side answered, null with no readings. */
  readAt: string | null;
};

export function summarizeWorldLensReadings(readings: WorldLensReadings): WorldLensSummary {
  let latestYear: number | null = null;
  let readAt: string | null = null;
  for (const reading of readings.values()) {
    if (latestYear === null || reading.year > latestYear) latestYear = reading.year;
    if (reading.fetchedAt && (readAt === null || reading.fetchedAt > readAt)) {
      readAt = reading.fetchedAt;
    }
  }
  return { count: readings.size, latestYear, readAt };
}

/** "38%" for a share, "4.6" for births per woman. Never a value the row did not carry. */
export function formatWorldLensValue(value: number, option: WorldLensOption): string {
  if (option.unit === 'percent') return `${Math.round(value)}%`;
  return value.toFixed(1);
}
