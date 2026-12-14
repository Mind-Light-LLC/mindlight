/**
 * HDX HAPI adapter (hapi.humdata.org/api/v2): the humanitarian API that keys
 * everything on ISO-3 locations and OCHA p-codes, which is why it is the
 * World Lens's source for anything BELOW the country.
 *
 * Shapes, checked live 2026-10-12. Every call carries `app_identifier`, the
 * base64 of "name:email" HAPI asks callers to send; it is identification,
 * not a secret, and it comes from HDX_HAPI_APP_IDENTIFIER. Pages are at most
 * 10,000 rows (`limit`), continued with `offset`; `fetchAllPages` walks them.
 *
 *   /metadata/location?output_format=json&limit=10000&offset=0
 *     -> { data: [ { code: "NER", name: "Niger", has_hrp, in_gho, from_cods } ] }  (249 rows)
 *   /metadata/admin1?location_code=NER&...
 *     -> { data: [ { code: "NE001", name: "Agadez", location_code: "NER", location_name } ] }
 *   /food-security-nutrition-poverty/poverty-rate?location_code=NER&...
 *     -> { data: [ { admin1_code: "NE001", admin1_name, admin_level: 1, mpi,
 *          headcount_ratio: 77.86, reference_period_start: "2006-01-01T00:00:00", ... } ] }
 *
 * The poverty series here is the Oxford MPI headcount ratio by admin-1, which
 * is a different measure from the World Bank's $2.15 line. It is bound to the
 * `poverty` lens at admin level 1 only and says so in its series code
 * (`MPI_HEADCOUNT`), so a receipt never reads as if the two were one number.
 *
 * No `any`. No em dashes.
 */

import {
  type Indicator,
  type IndicatorCode,
  type IndicatorGap,
  type IndicatorReading,
  indicatorRowRef,
} from '../../../domain/indicator.ts';
import type { Place, PlaceAdminLevel } from '../../../domain/place.ts';
import { bindingFor } from '../indicatorCatalog.ts';
import type { IndicatorQuery, WorldIndicatorSource } from '../sources.ts';
import { type FetchJson, isRecord, numberOrNull, yearOrNull } from './http.ts';

const API = 'https://hapi.humdata.org/api/v2';
export const HAPI_PAGE = 10_000;
const SOURCE = 'hdx_hapi' as const;
const MPI_SERIES = 'MPI_HEADCOUNT';
const MPI_URL = 'https://data.humdata.org/dataset/global-mpi';

export type HapiOptions = { fetchJson: FetchJson; appIdentifier: string | null };

/** Every row of a HAPI endpoint, page by page, or null when a page failed. */
export async function fetchAllPages(
  { fetchJson, appIdentifier }: HapiOptions,
  path: string,
  params: Record<string, string>,
): Promise<Record<string, unknown>[] | null> {
  if (!appIdentifier) return null;
  const rows: Record<string, unknown>[] = [];
  for (let offset = 0; ; offset += HAPI_PAGE) {
    const query = new URLSearchParams({
      ...params,
      output_format: 'json',
      limit: String(HAPI_PAGE),
      offset: String(offset),
      app_identifier: appIdentifier,
    });
    const res = await fetchJson(`${API}${path}?${query}`);
    if (!res.ok || !isRecord(res.body) || !Array.isArray(res.body.data)) return null;
    const page = res.body.data.filter(isRecord);
    rows.push(...page);
    if (page.length < HAPI_PAGE) return rows;
  }
}

/** Countries and first-level units as Places. No geometry: HAPI carries none. */
export async function hapiPlaces(options: HapiOptions, locationCode?: string): Promise<Place[]> {
  const countries = (await fetchAllPages(options, '/metadata/location', {})) ?? [];
  const admin1 = locationCode
    ? ((await fetchAllPages(options, '/metadata/admin1', { location_code: locationCode })) ?? [])
    : [];
  const places: Place[] = [];
  for (const row of countries) {
    if (typeof row.code !== 'string' || typeof row.name !== 'string') continue;
    places.push({
      id: row.code,
      name: row.name,
      adminLevel: 0,
      centroid: null,
      bbox: null,
      parent: null,
    });
  }
  for (const row of admin1) {
    if (typeof row.code !== 'string' || typeof row.name !== 'string') continue;
    const parent = typeof row.location_code === 'string' ? row.location_code : null;
    places.push({
      id: row.code,
      name: row.name,
      adminLevel: 1,
      centroid: null,
      bbox: null,
      parent,
    });
  }
  return places;
}

function gap(code: IndicatorCode, placeId: string, note: string): IndicatorGap {
  return { code, placeId, label: bindingFor(code).label, reason: 'no_data', source: SOURCE, note };
}

type MpiRow = { pcode: string; year: number; value: number };

function parseMpi(rows: Record<string, unknown>[]): MpiRow[] {
  const latest = new Map<string, MpiRow>();
  for (const row of rows) {
    const pcode = typeof row.admin1_code === 'string' ? row.admin1_code : null;
    const year = yearOrNull(row.reference_period_start);
    const value = numberOrNull(row.headcount_ratio);
    if (!pcode || year === null || value === null || row.admin_level !== 1) continue;
    const prior = latest.get(pcode);
    if (!prior || year > prior.year) latest.set(pcode, { pcode, year, value });
  }
  return [...latest.values()];
}

function toIndicator(row: MpiRow): Indicator {
  return {
    code: 'poverty',
    placeId: row.pcode,
    label: `${bindingFor('poverty').label} (multidimensional, MPI)`,
    unit: 'percent',
    source: SOURCE,
    sourceUrl: MPI_URL,
    seriesCode: MPI_SERIES,
    year: row.year,
    value: row.value,
    confidence: 'source',
    rowRef: indicatorRowRef(SOURCE, MPI_SERIES, row.pcode, row.year),
  };
}

/** Sub-national poverty (MPI headcount) by admin-1 p-code. Nothing at country level. */
export function hapiPovertySource(options: HapiOptions): WorldIndicatorSource {
  const read = async ({ code, placeIds, year }: IndicatorQuery): Promise<IndicatorReading[]> => {
    if (code !== 'poverty')
      return placeIds.map((p) => gap(code, p, 'HDX HAPI does not publish this series'));
    const countries = [...new Set(placeIds.map((p) => p.slice(0, 2)))];
    const byCountry = new Map<string, MpiRow[] | null>();
    for (const prefix of countries) {
      // A p-code's first two letters are its country's alpha-2; HAPI filters by
      // ISO-3, so the admin1 list is read through the country list once.
      const places = await hapiPlaces(options);
      const country = places.find((p) => p.adminLevel === 0 && p.id.startsWith(prefix));
      const rows = country
        ? await fetchAllPages(options, '/food-security-nutrition-poverty/poverty-rate', {
            location_code: country.id,
          })
        : null;
      byCountry.set(prefix, rows ? parseMpi(rows) : null);
    }
    return placeIds.map((placeId) => {
      if (/^[A-Z]{3}$/.test(placeId))
        return gap(code, placeId, 'HAPI poverty is sub-national (admin-1 p-codes) only');
      const rows = byCountry.get(placeId.slice(0, 2));
      if (rows === null || rows === undefined)
        return gap(code, placeId, 'HDX HAPI: not configured or unreachable');
      const hit = rows.find((r) => r.pcode === placeId && (year === null || r.year === year));
      return hit ? toIndicator(hit) : gap(code, placeId, `no ${MPI_SERIES} row for ${placeId}`);
    });
  };

  const readAll = async (code: IndicatorCode, adminLevel: PlaceAdminLevel, year: number | null) => {
    if (code !== 'poverty' || adminLevel !== 1) return [];
    const rows = await fetchAllPages(options, '/food-security-nutrition-poverty/poverty-rate', {});
    if (!rows) return [];
    return parseMpi(rows)
      .filter((r) => year === null || r.year === year)
      .map(toIndicator);
  };

  return { id: SOURCE, read, readAll };
}
