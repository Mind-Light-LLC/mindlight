/**
 * UNICEF adapter: the SDMX API behind data.unicef.org, for children out of
 * school (ED_ROFST_L1, out-of-school rate, primary age, both sexes, all
 * quintiles, all residences, percent).
 *
 * Shape, checked live 2026-10-12:
 *
 *   GET https://sdmx.data.unicef.org/ws/public/sdmxapi/rest/data/UNICEF,EDUCATION,1.0/
 *       NER+KEN.ED_ROFST_L1._T.ISCED11_1._T._T.PCNT?format=sdmx-json&lastNObservations=1
 *
 *   Key order: REF_AREA.INDICATOR.SEX.EDUCATION_LEVEL.WEALTH_QUINTILE.RESIDENCE.UNIT_MEASURE
 *   Body: data.structure.dimensions.series[] (ids and values, REF_AREA first),
 *         data.structure.dimensions.observation[0].values[] (TIME_PERIOD),
 *         data.dataSets[0].series["i:j:k:..."] = { observations: { "n": [value, ...attrs] } }
 *
 *   An empty REF_AREA (`.ED_ROFST_L1...`) returns every area, including UNICEF
 *   regional aggregates whose ids are not three letters; `readAll` keeps ISO-3.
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
import type { PlaceAdminLevel } from '../../../domain/place.ts';
import { bindingFor } from '../indicatorCatalog.ts';
import type { IndicatorQuery, WorldIndicatorSource } from '../sources.ts';
import { type FetchJson, isRecord, numberOrNull, yearOrNull } from './http.ts';

const API = 'https://sdmx.data.unicef.org/ws/public/sdmxapi/rest/data/UNICEF,EDUCATION,1.0';
const KEY_TAIL = '._T.ISCED11_1._T._T.PCNT';
const SOURCE = 'unicef' as const;

type Obs = { area: string; year: number; value: number };

/** Walk the SDMX-JSON into (area, year, value) triples, latest per area. */
export function parseSdmx(body: unknown): Obs[] | null {
  if (!isRecord(body) || !isRecord(body.data)) return null;
  const { structure, dataSets } = body.data;
  if (!isRecord(structure) || !isRecord(structure.dimensions) || !Array.isArray(dataSets)) {
    return null;
  }
  const series = structure.dimensions.series;
  const observation = structure.dimensions.observation;
  if (!Array.isArray(series) || !Array.isArray(observation)) return null;
  const areaDim = series.findIndex((d) => isRecord(d) && d.id === 'REF_AREA');
  const areaDef = series[areaDim];
  const timeDef = observation[0];
  if (!isRecord(areaDef) || !Array.isArray(areaDef.values) || !isRecord(timeDef)) return null;
  const areas = areaDef.values.map((v) => (isRecord(v) && typeof v.id === 'string' ? v.id : ''));
  const times = Array.isArray(timeDef.values)
    ? timeDef.values.map((v) => (isRecord(v) ? yearOrNull(v.id) : null))
    : [];
  const first = dataSets[0];
  if (!isRecord(first) || !isRecord(first.series)) return [];
  const out: Obs[] = [];
  for (const [key, entry] of Object.entries(first.series)) {
    const area = areas[Number(key.split(':')[areaDim])] ?? '';
    if (!area || !isRecord(entry) || !isRecord(entry.observations)) continue;
    let best: Obs | null = null;
    for (const [t, cell] of Object.entries(entry.observations)) {
      const year = times[Number(t)] ?? null;
      const value = Array.isArray(cell) ? numberOrNull(cell[0]) : null;
      if (year === null || value === null) continue;
      if (!best || year > best.year) best = { area, year, value };
    }
    if (best) out.push(best);
  }
  return out;
}

function gap(code: IndicatorCode, placeId: string, note: string): IndicatorGap {
  return { code, placeId, label: bindingFor(code).label, reason: 'no_data', source: SOURCE, note };
}

function toIndicator(code: IndicatorCode, obs: Obs): Indicator | null {
  const binding = bindingFor(code);
  if (!binding.seriesCode || !binding.sourceUrl) return null;
  return {
    code,
    placeId: obs.area,
    label: binding.label,
    unit: binding.unit,
    source: SOURCE,
    sourceUrl: binding.sourceUrl,
    seriesCode: binding.seriesCode,
    year: obs.year,
    value: obs.value,
    confidence: 'source',
    rowRef: indicatorRowRef(SOURCE, binding.seriesCode, obs.area, obs.year),
  };
}

function url(areas: string, series: string, year: number | null): string {
  const period = year ? `startPeriod=${year}&endPeriod=${year}` : 'lastNObservations=1';
  return `${API}/${areas}.${series}${KEY_TAIL}?format=sdmx-json&${period}`;
}

export function unicefSource(fetchJson: FetchJson): WorldIndicatorSource {
  const read = async ({ code, placeIds, year }: IndicatorQuery): Promise<IndicatorReading[]> => {
    const binding = bindingFor(code);
    if (binding.source !== SOURCE || !binding.seriesCode) {
      return placeIds.map((p) => gap(code, p, 'UNICEF does not publish this series'));
    }
    const countries = placeIds.filter((p) => /^[A-Z]{3}$/.test(p));
    const res = countries.length
      ? await fetchJson(url(countries.join('+'), binding.seriesCode, year))
      : null;
    const obs = res && res.ok ? parseSdmx(res.body) : null;
    const failure =
      res && !res.ok ? res.reason : res && obs === null ? 'unreadable response' : null;
    return placeIds.map((placeId) => {
      if (!countries.includes(placeId))
        return gap(code, placeId, 'UNICEF publishes this by country (ISO-3) only');
      if (failure) return gap(code, placeId, `UNICEF API: ${failure}`);
      const hit = obs?.find((o) => o.area === placeId);
      return (
        (hit && toIndicator(code, hit)) ??
        gap(code, placeId, `no ${binding.seriesCode} row for ${placeId}`)
      );
    });
  };

  const readAll = async (code: IndicatorCode, adminLevel: PlaceAdminLevel, year: number | null) => {
    const binding = bindingFor(code);
    if (adminLevel !== 0 || binding.source !== SOURCE || !binding.seriesCode) return [];
    const res = await fetchJson(url('', binding.seriesCode, year));
    if (!res.ok) return [];
    const out: Indicator[] = [];
    for (const obs of parseSdmx(res.body) ?? []) {
      if (!/^[A-Z]{3}$/.test(obs.area)) continue;
      const reading = toIndicator(code, obs);
      if (reading) out.push(reading);
    }
    return out;
  };

  return { id: SOURCE, read, readAll };
}
