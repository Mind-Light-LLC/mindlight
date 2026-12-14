/**
 * The receipt line under a World Lens answer: "How I got this".
 *
 * One line per verb call, built from the verb's own result and nothing else,
 * so a receipt can never say more than the data does. The UI prints `line`
 * under the answer; MCP clients and Phil get the structured fields beside it.
 * A verb that answered from no source says so in the line ("no source") and a
 * verb that read a publisher names it with the series code and the year the
 * values describe.
 *
 * No `any`. No em dashes.
 */

import type { IndicatorSourceId } from '../../domain/indicator.ts';

export type WorldLensReceipt = {
  /** The capability that produced it, e.g. `world_indicator`. */
  verb: string;
  /** The publisher, or `nonprofits` for the directory, or `no_source`. */
  source: IndicatorSourceId | 'nonprofits' | 'world_lens_place_index' | 'no_source';
  /** The publisher's series code, when a publisher answered. */
  seriesCode: string | null;
  /** The lens, when the verb is about one. */
  code: string | null;
  /** Place ids the answer covers, in answer order, capped for the line. */
  places: string[];
  /** The latest year the values describe; null when no value was returned. */
  year: number | null;
  /** Rows with a value, or organizations, or places framed. */
  count: number;
  /** Gaps (no_source or no_data) in the same answer. */
  gaps: number;
  /** The printable line. */
  line: string;
};

const SOURCE_LABEL: Readonly<Record<WorldLensReceipt['source'], string>> = {
  world_bank: 'World Bank',
  world_bank_pip: 'World Bank PIP',
  unicef: 'UNICEF',
  un_wpp: 'UN WPP',
  hdx_hapi: 'HDX HAPI',
  nonprofits: 'Mind Light directory',
  world_lens_place_index: 'place index',
  no_source: 'no source',
};

const MAX_PLACES_IN_LINE = 6;

function isSource(value: unknown): value is WorldLensReceipt['source'] {
  return typeof value === 'string' && value in SOURCE_LABEL;
}

function placesOf(data: Record<string, unknown>): string[] {
  if (Array.isArray(data.placeIds))
    return data.placeIds.filter((p): p is string => typeof p === 'string');
  if (Array.isArray(data.readings)) {
    return data.readings
      .map((r) =>
        typeof r === 'object' && r !== null ? (r as { placeId?: unknown }).placeId : null,
      )
      .filter((p): p is string => typeof p === 'string');
  }
  const place = data.place;
  if (
    typeof place === 'object' &&
    place !== null &&
    typeof (place as { id?: unknown }).id === 'string'
  ) {
    return [(place as { id: string }).id];
  }
  return [];
}

function placesText(places: string[]): string {
  if (places.length === 0) return 'no places';
  const shown = places.slice(0, MAX_PLACES_IN_LINE).join(', ');
  const more = places.length - MAX_PLACES_IN_LINE;
  return more > 0 ? `${shown} and ${more} more` : shown;
}

/** Build the receipt from a verb's `data` and `provenance.source`. */
export function worldLensReceipt(
  verb: string,
  data: Record<string, unknown>,
  provenanceSource: string | undefined,
): WorldLensReceipt {
  const source = isSource(data.source)
    ? data.source
    : isSource(provenanceSource)
      ? provenanceSource
      : 'no_source';
  const seriesCode = typeof data.seriesCode === 'string' ? data.seriesCode : null;
  const code = typeof data.code === 'string' ? data.code : null;
  const places = placesOf(data);
  const year = typeof data.year === 'number' ? data.year : null;
  const count = typeof data.count === 'number' ? data.count : places.length;
  const gaps = typeof data.gaps === 'number' ? data.gaps : 0;
  const parts = [SOURCE_LABEL[source]];
  if (seriesCode) parts.push(seriesCode);
  parts.push(placesText(places));
  if (year !== null) parts.push(String(year));
  parts.push(
    `${count} ${verb === 'world_who_works_here' ? 'organization' : verb === 'map_focus' ? 'place' : 'row'}${count === 1 ? '' : 's'}`,
  );
  if (gaps > 0) parts.push(`${gaps} without data`);
  return { verb, source, seriesCode, code, places, year, count, gaps, line: parts.join(' · ') };
}
