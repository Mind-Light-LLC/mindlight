/**
 * Indicator: one measured fact about one place, with the row it came from.
 *
 * The World Lens shades the globe with six of these (poverty, homelessness,
 * children out of school, girls finishing primary school, adult literacy,
 * births per woman). The ground rule of this world model applies to the world
 * the same way it applies to a nonprofit: anything Phil presents as a number
 * must trace to a row someone else published. So a reading is either an
 * `Indicator`, which carries its source, year and `rowRef`, or an
 * `IndicatorGap`, which says why there is no number. There is no third shape
 * and there is no zero that means "unknown".
 *
 * No `any`. No em dashes.
 */

import type { PlaceId } from './place.ts';

/** The six lenses the map offers. Stable identifiers; the UI reads labels from the catalog. */
export type IndicatorCode =
  | 'poverty'
  | 'homelessness'
  | 'children_out_of_school'
  | 'girls_finishing_primary'
  | 'adult_literacy'
  | 'births_per_woman';

export const INDICATOR_CODES: readonly IndicatorCode[] = Object.freeze([
  'poverty',
  'homelessness',
  'children_out_of_school',
  'girls_finishing_primary',
  'adult_literacy',
  'births_per_woman',
]);

export function isIndicatorCode(value: unknown): value is IndicatorCode {
  return typeof value === 'string' && (INDICATOR_CODES as readonly string[]).includes(value);
}

/** Units the legend and tiles know how to print. */
export type IndicatorUnit = 'percent' | 'count' | 'per_woman' | 'per_thousand';

/**
 * How much weight a reading can bear. A source's own flag (estimate, modeled,
 * provisional) lowers it; the absence of a flag does not raise it above `source`.
 */
export type IndicatorConfidence = 'source' | 'estimate' | 'modeled';

/** The publishers a reading may cite. An adapter is one of these, never "us". */
export type IndicatorSourceId = 'world_bank' | 'world_bank_pip' | 'unicef' | 'un_wpp' | 'hdx_hapi';

export type Indicator = {
  code: IndicatorCode;
  placeId: PlaceId;
  /** The label as the legend prints it, e.g. "Girls finishing primary school". */
  label: string;
  unit: IndicatorUnit;
  source: IndicatorSourceId;
  /** The page a person can open to see the same number. */
  sourceUrl: string;
  /** The publisher's series code, e.g. `SE.PRM.CMPT.FE.ZS`. */
  seriesCode: string;
  /** The year the value describes, not the year it was fetched. */
  year: number;
  value: number;
  confidence?: IndicatorConfidence;
  /**
   * The exact row: `<source>:<seriesCode>:<placeId>:<year>` by convention, so a
   * receipt line can be rebuilt from it and a cache row can be keyed on it.
   */
  rowRef: string;
};

/**
 * Why there is no number. `no_source` is structural (nobody publishes it:
 * homelessness has no global series); `no_data` is a hole in a source that
 * exists (the series skips this place or year). The UI prints "No data yet"
 * for both and never a zero; the receipt prints the reason.
 */
export type IndicatorGapReason = 'no_source' | 'no_data';

export type IndicatorGap = {
  code: IndicatorCode;
  placeId: PlaceId;
  label: string;
  reason: IndicatorGapReason;
  /** Which source was asked, when one exists; null for `no_source`. */
  source: IndicatorSourceId | null;
  note: string;
};

export type IndicatorReading = Indicator | IndicatorGap;

export function isIndicatorGap(reading: IndicatorReading): reading is IndicatorGap {
  return 'reason' in reading;
}

/** Build the canonical row reference. One place, one spelling. */
export function indicatorRowRef(
  source: IndicatorSourceId,
  seriesCode: string,
  placeId: PlaceId,
  year: number,
): string {
  return `${source}:${seriesCode}:${placeId}:${year}`;
}
