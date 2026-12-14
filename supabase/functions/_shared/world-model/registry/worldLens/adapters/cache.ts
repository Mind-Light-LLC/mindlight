/**
 * Read-through cache over any `WorldIndicatorSource`, backed by
 * public.world_indicator_cache (migration 20261012230312).
 *
 * A row is evidence of a fetch: it keeps the publisher's value, year, series
 * code, page and rowRef, plus when it was fetched. `read` serves a place from
 * the cache while its row is younger than the TTL and asks the publisher only
 * for the misses; what the publisher answers with a value is written back.
 * Gaps are never cached, so a hole closes the moment the publisher fills it,
 * and nothing in this file turns a miss into a zero.
 *
 * The client type is the narrowest surface the cache needs; the service-role
 * supabase-js client satisfies it structurally. Only the Edge function writes
 * (RLS lets no browser role insert), and a failed write is logged by the
 * caller's choice, never surfaced as a failed read: the publisher's answer is
 * already in hand.
 *
 * No `any`. No em dashes.
 */

import {
  type Indicator,
  type IndicatorCode,
  type IndicatorConfidence,
  type IndicatorReading,
  type IndicatorUnit,
  isIndicatorGap,
} from '../../../domain/indicator.ts';
import type { PlaceAdminLevel } from '../../../domain/place.ts';
import { bindingFor } from '../indicatorCatalog.ts';
import type { IndicatorQuery, WorldIndicatorSource } from '../sources.ts';
import { isRecord, numberOrNull } from './http.ts';

export const CACHE_TABLE = 'world_indicator_cache';
const DEFAULT_TTL_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

type RowsResult = { data: unknown[] | null; error: { message: string } | null };

export type CacheSelect = {
  eq(column: string, value: unknown): CacheSelect;
  in(column: string, values: unknown[]): CacheSelect;
  is(column: string, value: null): CacheSelect;
  then<T>(resolve: (value: RowsResult) => T): Promise<T>;
};

export type CacheDb = {
  from(table: string): {
    select(columns: string): CacheSelect;
    upsert(
      rows: Record<string, unknown>[],
      options: { onConflict: string },
    ): PromiseLike<{ error: { message: string } | null }>;
  };
};

export type CacheOptions = {
  db: CacheDb;
  ttlDays?: number;
  now?: () => number;
  /** Receives a failed write; defaults to silence so a read never fails on it. */
  onWriteError?: (message: string) => void;
};

const UNITS: readonly IndicatorUnit[] = ['percent', 'count', 'per_woman', 'per_thousand'];
const CONFIDENCES: readonly IndicatorConfidence[] = ['source', 'estimate', 'modeled'];

type CachedRow = Indicator & { fetchedAt: number };

function rowToIndicator(code: IndicatorCode, raw: unknown): CachedRow | null {
  if (!isRecord(raw)) return null;
  const year = numberOrNull(raw.year);
  const value = numberOrNull(raw.value);
  const fetchedAt = typeof raw.fetched_at === 'string' ? Date.parse(raw.fetched_at) : NaN;
  const unit = UNITS.find((u) => u === raw.unit);
  const source = raw.source;
  if (
    typeof raw.place_id !== 'string' ||
    year === null ||
    value === null ||
    !unit ||
    typeof source !== 'string' ||
    typeof raw.series_code !== 'string' ||
    typeof raw.source_url !== 'string' ||
    typeof raw.row_ref !== 'string' ||
    Number.isNaN(fetchedAt)
  ) {
    return null;
  }
  const confidence = CONFIDENCES.find((c) => c === raw.confidence);
  return {
    code,
    placeId: raw.place_id,
    label: bindingFor(code).label,
    unit,
    source: source as Indicator['source'],
    sourceUrl: raw.source_url,
    seriesCode: raw.series_code,
    year,
    value,
    ...(confidence ? { confidence } : {}),
    rowRef: raw.row_ref,
    fetchedAt,
  };
}

function toRow(reading: Indicator, fetchedAtIso: string): Record<string, unknown> {
  return {
    source: reading.source,
    code: reading.code,
    place_id: reading.placeId,
    year: reading.year,
    value: reading.value,
    unit: reading.unit,
    series_code: reading.seriesCode,
    source_url: reading.sourceUrl,
    row_ref: reading.rowRef,
    confidence: reading.confidence ?? null,
    fetched_at: fetchedAtIso,
    updated_at: fetchedAtIso,
  };
}

export function cachedSource(
  inner: WorldIndicatorSource,
  options: CacheOptions,
): WorldIndicatorSource {
  const ttlMs = (options.ttlDays ?? DEFAULT_TTL_DAYS) * DAY_MS;
  const now = options.now ?? (() => Date.now());
  const onWriteError = options.onWriteError ?? (() => {});

  const remember = async (readings: IndicatorReading[]) => {
    const rows = readings
      .filter((r): r is Indicator => !isIndicatorGap(r))
      .map((r) => toRow(r, new Date(now()).toISOString()));
    if (rows.length === 0) return;
    const { error } = await options.db
      .from(CACHE_TABLE)
      .upsert(rows, { onConflict: 'source,code,place_id,year' });
    if (error) onWriteError(error.message);
  };

  const read = async (query: IndicatorQuery): Promise<IndicatorReading[]> => {
    const { code, placeIds, year } = query;
    let select = options.db
      .from(CACHE_TABLE)
      .select(
        'place_id,year,value,unit,source,series_code,source_url,row_ref,confidence,fetched_at',
      )
      .eq('source', inner.id)
      .eq('code', code)
      .in('place_id', placeIds)
      .is('deleted_at', null);
    if (year !== null) select = select.eq('year', year);
    const { data, error } = await select;
    const fresh = new Map<string, CachedRow>();
    const cutoff = now() - ttlMs;
    if (!error && Array.isArray(data)) {
      for (const raw of data) {
        const row = rowToIndicator(code, raw);
        if (!row || row.fetchedAt < cutoff) continue;
        const prior = fresh.get(row.placeId);
        if (!prior || row.year > prior.year) fresh.set(row.placeId, row);
      }
    }
    const misses = placeIds.filter((p) => !fresh.has(p));
    const fetched = misses.length ? await inner.read({ code, placeIds: misses, year }) : [];
    await remember(fetched);
    const byPlace = new Map(fetched.map((r) => [r.placeId, r]));
    return placeIds.map((placeId) => {
      const hit = fresh.get(placeId);
      if (hit) {
        const { fetchedAt: _fetchedAt, ...reading } = hit;
        return reading;
      }
      return (
        byPlace.get(placeId) ?? {
          code,
          placeId,
          label: bindingFor(code).label,
          reason: 'no_data' as const,
          source: inner.id,
          note: 'the publisher returned no reading for this place',
        }
      );
    });
  };

  const readAll = async (code: IndicatorCode, adminLevel: PlaceAdminLevel, year: number | null) => {
    const rows = await inner.readAll(code, adminLevel, year);
    await remember(rows);
    return rows;
  };

  return { id: inner.id, read, readAll };
}
