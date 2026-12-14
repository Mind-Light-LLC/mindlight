/**
 * UN World Population Prospects adapter: the UN data portal API, which since
 * 2024 answers only with a bearer token. Checked live 2026-10-12: an
 * unauthenticated request returns 401.
 *
 * Births per woman is bound to the World Bank series (SP.DYN.TFRT.IN, itself
 * sourced from WPP), so the map does not depend on this adapter. It exists so
 * the lens can cite the UN directly once a token is configured
 * (UN_WPP_API_TOKEN), and until then it answers `no_data` naming the token,
 * never a number.
 *
 * The request shape below follows the portal's documented v1 endpoints
 * (indicator 19 is the total fertility rate; locations are UN M49 ids, read
 * from /locations with their iso3). It is UNVERIFIED against a live token on
 * this machine; the parser is pinned against the documented sample in the
 * tests. Treat the first authenticated run as the verification.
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

const API = 'https://population.un.org/dataportalapi/api/v1';
const SOURCE = 'un_wpp' as const;
const TFR_INDICATOR = 19;
const WPP_URL = 'https://population.un.org/wpp/';
const NOT_CONFIGURED =
  'UN WPP data portal needs UN_WPP_API_TOKEN; not configured, nothing was read';

export type WppOptions = { fetchJson: FetchJson; token: string | null };

type WppRow = { iso3: string; year: number; value: number };

/** `{ data: [ { iso3, timeLabel: "2022", variant: "Median", value } ] }`, median variant only. */
export function parseWpp(body: unknown): WppRow[] | null {
  if (!isRecord(body) || !Array.isArray(body.data)) return null;
  const out: WppRow[] = [];
  for (const row of body.data) {
    if (!isRecord(row) || (row.variant !== undefined && row.variant !== 'Median')) continue;
    const iso3 = typeof row.iso3 === 'string' ? row.iso3 : null;
    const year = yearOrNull(row.timeLabel);
    const value = numberOrNull(row.value);
    if (iso3 && year !== null && value !== null) out.push({ iso3, year, value });
  }
  return out;
}

function gap(code: IndicatorCode, placeId: string, note: string): IndicatorGap {
  return { code, placeId, label: bindingFor(code).label, reason: 'no_data', source: SOURCE, note };
}

export function unWppSource({ fetchJson, token }: WppOptions): WorldIndicatorSource {
  const read = async ({ code, placeIds, year }: IndicatorQuery): Promise<IndicatorReading[]> => {
    if (code !== 'births_per_woman')
      return placeIds.map((p) => gap(code, p, 'WPP is bound to births per woman only'));
    if (!token) return placeIds.map((p) => gap(code, p, NOT_CONFIGURED));
    const binding = bindingFor(code);
    const locations = await fetchJson(`${API}/locations?format=json&pageSize=400`);
    const ids = new Map<string, number>();
    if (locations.ok && isRecord(locations.body) && Array.isArray(locations.body.data)) {
      for (const loc of locations.body.data) {
        if (isRecord(loc) && typeof loc.iso3 === 'string' && typeof loc.id === 'number')
          ids.set(loc.iso3, loc.id);
      }
    }
    const wanted = placeIds.filter((p) => ids.has(p)).map((p) => ids.get(p)!);
    const span = year ? `${year}/${year}` : '2020/2030';
    const res = wanted.length
      ? await fetchJson(
          `${API}/data/indicators/${TFR_INDICATOR}/locations/${wanted.join(',')}/start/${span.split('/')[0]}/end/${span.split('/')[1]}?format=json&pageSize=400`,
        )
      : null;
    const rows = res && res.ok ? parseWpp(res.body) : null;
    return placeIds.map((placeId) => {
      if (!ids.has(placeId)) return gap(code, placeId, 'not a WPP location');
      if (!rows)
        return gap(
          code,
          placeId,
          `UN WPP API: ${res && !res.ok ? res.reason : 'unreadable response'}`,
        );
      const hits = rows.filter((r) => r.iso3 === placeId);
      const hit = hits.sort((a, b) => b.year - a.year)[0];
      if (!hit || !binding.seriesCode)
        return gap(code, placeId, `no WPP fertility row for ${placeId}`);
      return {
        code,
        placeId,
        label: binding.label,
        unit: binding.unit,
        source: SOURCE,
        sourceUrl: WPP_URL,
        seriesCode: `WPP_TFR_${TFR_INDICATOR}`,
        year: hit.year,
        value: hit.value,
        confidence: hit.year > new Date().getUTCFullYear() ? 'modeled' : 'estimate',
        rowRef: indicatorRowRef(SOURCE, `WPP_TFR_${TFR_INDICATOR}`, placeId, hit.year),
      } satisfies Indicator;
    });
  };

  // Ranking the whole world through the portal is hundreds of locations per
  // call; the World Bank series answers that question, so this source does not.
  const readAll = (_code: IndicatorCode, _adminLevel: PlaceAdminLevel, _year: number | null) =>
    Promise.resolve<Indicator[]>([]);

  return { id: SOURCE, read, readAll };
}
