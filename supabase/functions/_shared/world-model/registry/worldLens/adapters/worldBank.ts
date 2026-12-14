/**
 * World Bank adapter: the Indicators API v2, which also carries the PIP
 * poverty series (SI.POV.DDAY is published by the Poverty and Inequality
 * Platform and served through the same endpoint).
 *
 * Shapes, checked live 2026-10-12:
 *
 *   GET /v2/country/NER%3BKEN/indicator/SE.PRM.CMPT.FE.ZS?format=json&mrnev=1&per_page=N
 *   -> [ { page, pages, per_page, total, lastupdated }, [ { indicator: { id, value },
 *        country: { id: "NE", value: "Niger" }, countryiso3code: "NER", date: "2024",
 *        value: 40.59 | null, obs_status, decimal } ] ]
 *
 *   `mrnev=1` returns the most recent non-empty value per country, so "latest"
 *   needs no second pass. A specific year uses `date=YYYY` instead.
 *
 *   GET /v2/country/all/... returns aggregates too (EAS, FCV, IDA, and one row
 *   with an empty iso3). The country list, GET /v2/country?format=json, marks
 *   an aggregate with `region.id === "NA"`; the adapter fetches that list once
 *   per isolate and keeps only real countries for `readAll`.
 *
 * Every reading cites the series page on data.worldbank.org and carries
 * `rowRef = world_bank:<series>:<ISO3>:<year>`. A null value or an unknown
 * place is a `no_data` gap, never a zero.
 *
 * No `any`. No em dashes.
 */

import {
  type Indicator,
  type IndicatorCode,
  type IndicatorGap,
  type IndicatorReading,
  type IndicatorSourceId,
  indicatorRowRef,
} from '../../../domain/indicator.ts';
import type { PlaceAdminLevel, PlaceId } from '../../../domain/place.ts';
import { bindingFor } from '../indicatorCatalog.ts';
import type { IndicatorQuery, WorldIndicatorSource } from '../sources.ts';
import { type FetchJson, isRecord, numberOrNull, yearOrNull } from './http.ts';

const API = 'https://api.worldbank.org/v2';
const PER_PAGE = 400;

type WbRow = { iso3: string; year: number; value: number | null; status: string };

function parseRows(body: unknown): WbRow[] | null {
  if (!Array.isArray(body) || body.length < 2 || !Array.isArray(body[1])) return null;
  const rows: WbRow[] = [];
  for (const raw of body[1]) {
    if (!isRecord(raw)) continue;
    const iso3 = typeof raw.countryiso3code === 'string' ? raw.countryiso3code : '';
    const year = yearOrNull(raw.date);
    if (!iso3 || year === null) continue;
    rows.push({
      iso3,
      year,
      value: numberOrNull(raw.value),
      status: typeof raw.obs_status === 'string' ? raw.obs_status : '',
    });
  }
  return rows;
}

function gap(
  code: IndicatorCode,
  placeId: PlaceId,
  source: IndicatorSourceId,
  note: string,
): IndicatorGap {
  return { code, placeId, label: bindingFor(code).label, reason: 'no_data', source, note };
}

function toIndicator(code: IndicatorCode, source: IndicatorSourceId, row: WbRow): Indicator | null {
  const binding = bindingFor(code);
  if (row.value === null || !binding.seriesCode || !binding.sourceUrl) return null;
  return {
    code,
    placeId: row.iso3,
    label: binding.label,
    unit: binding.unit,
    source,
    sourceUrl: binding.sourceUrl,
    seriesCode: binding.seriesCode,
    year: row.year,
    value: row.value,
    confidence: row.status === 'E' ? 'estimate' : 'source',
    rowRef: indicatorRowRef(source, binding.seriesCode, row.iso3, row.year),
  };
}

export type WorldBankOptions = {
  fetchJson: FetchJson;
  /** `world_bank` for the WDI series, `world_bank_pip` for SI.POV.DDAY. */
  id: IndicatorSourceId;
};

/**
 * Real countries per the World Bank's own list. Memoized per isolate: the list
 * changes a few times a decade.
 */
async function countryIds(fetchJson: FetchJson, memo: { ids: Set<string> | null }) {
  if (memo.ids) return memo.ids;
  const res = await fetchJson(`${API}/country?format=json&per_page=${PER_PAGE}`);
  const ids = new Set<string>();
  if (res.ok && Array.isArray(res.body) && Array.isArray(res.body[1])) {
    for (const raw of res.body[1]) {
      if (!isRecord(raw) || typeof raw.id !== 'string') continue;
      const region = isRecord(raw.region) ? raw.region.id : null;
      if (region !== 'NA') ids.add(raw.id);
    }
  }
  if (ids.size > 0) memo.ids = ids;
  return ids;
}

export function worldBankSource(options: WorldBankOptions): WorldIndicatorSource {
  const { fetchJson, id } = options;
  const memo: { ids: Set<string> | null } = { ids: null };

  const read = async ({ code, placeIds, year }: IndicatorQuery): Promise<IndicatorReading[]> => {
    const binding = bindingFor(code);
    if (!binding.seriesCode) return placeIds.map((p) => gap(code, p, id, 'no series bound'));
    const countries = placeIds.filter((p) => /^[A-Z]{3}$/.test(p));
    const selector = year ? `date=${year}` : 'mrnev=1';
    const url = `${API}/country/${encodeURIComponent(countries.join(';'))}/indicator/${binding.seriesCode}?format=json&${selector}&per_page=${PER_PAGE}`;
    const res = countries.length ? await fetchJson(url) : null;
    const rows = res && res.ok ? parseRows(res.body) : null;
    const failure =
      res && !res.ok ? res.reason : rows === null && res ? 'unreadable response' : null;
    return placeIds.map((placeId) => {
      if (!countries.includes(placeId)) {
        return gap(code, placeId, id, 'World Bank series are published by country (ISO-3) only');
      }
      if (failure) return gap(code, placeId, id, `World Bank API: ${failure}`);
      const row = rows?.find((r) => r.iso3 === placeId);
      const reading = row ? toIndicator(code, id, row) : null;
      return reading ?? gap(code, placeId, id, `no ${binding.seriesCode} row for ${placeId}`);
    });
  };

  const readAll = async (
    code: IndicatorCode,
    adminLevel: PlaceAdminLevel,
    year: number | null,
  ): Promise<Indicator[]> => {
    const binding = bindingFor(code);
    if (adminLevel !== 0 || !binding.seriesCode) return [];
    const selector = year ? `date=${year}` : 'mrnev=1';
    const url = `${API}/country/all/indicator/${binding.seriesCode}?format=json&${selector}&per_page=${PER_PAGE}`;
    const [res, real] = await Promise.all([fetchJson(url), countryIds(fetchJson, memo)]);
    if (!res.ok) return [];
    const rows = parseRows(res.body) ?? [];
    const out: Indicator[] = [];
    for (const row of rows) {
      if (!real.has(row.iso3)) continue;
      const reading = toIndicator(code, id, row);
      if (reading) out.push(reading);
    }
    return out;
  };

  return { id, read, readAll };
}
