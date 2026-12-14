/**
 * World Lens state: which lens is on, and the readings it shades with.
 *
 * Off is the default, so the globe opens as it did before the lens existed.
 * A lens on asks the public `world-lens` function for the whole world
 * (`utils/worldLensRead.ts`). No publisher (Without a home) never fetches:
 * `no_source`. A failed read is `error` and shades nothing.
 */
import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { readWorldLensSeries } from '../utils/worldLensRead';
import {
  isWorldLensCode,
  worldLensOption,
  type WorldLensCode,
  type WorldLensOption,
} from '../utils/worldLensCatalog';
import {
  EMPTY_WORLD_LENS_READINGS,
  latestWorldLensReadings,
  summarizeWorldLensReadings,
  type WorldLensReadings,
  type WorldLensSummary,
} from '../utils/worldLensRamp';

export type WorldLensStatus = 'off' | 'no_source' | 'loading' | 'error' | 'ready';

export interface WorldLensState {
  code: WorldLensCode | null;
  option: WorldLensOption | null;
  status: WorldLensStatus;
  readings: WorldLensReadings;
  summary: WorldLensSummary;
  /** Why the series is empty, when the verb said so. */
  note: string | null;
  /** Null for Off; the option for anything else, so the panel and legend agree. */
  select: (code: WorldLensCode | null) => void;
  retry: () => void;
}

export const WORLD_LENS_QUERY_KEY = 'world-lens-indicator';

export function useWorldLens(): WorldLensState {
  const [code, setCode] = useState<WorldLensCode | null>(null);
  const option = code ? worldLensOption(code) : null;
  const hasSource = option !== null && option.seriesCode !== null;

  const query = useQuery({
    queryKey: [WORLD_LENS_QUERY_KEY, code],
    queryFn: async () => {
      if (!code) return null;
      const { data, error } = await readWorldLensSeries(code);
      if (error || !data) throw error ?? new Error('The World Lens answered nothing.');
      return data;
    },
    enabled: hasSource,
    // Publishers revise a series a few times a year, and the Edge side caches
    // the read for five minutes; the legend prints when it answered.
    staleTime: 60 * 60 * 1000,
    gcTime: 2 * 60 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  const readings = useMemo<WorldLensReadings>(() => {
    if (!option || !hasSource || !query.data) return EMPTY_WORLD_LENS_READINGS;
    return latestWorldLensReadings(query.data.rows, option, query.data.asOf);
  }, [option, hasSource, query.data]);

  const summary = useMemo(() => summarizeWorldLensReadings(readings), [readings]);

  const select = useCallback((next: WorldLensCode | null) => {
    setCode(next !== null && isWorldLensCode(next) ? next : null);
  }, []);

  const { refetch } = query;
  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  let status: WorldLensStatus = 'off';
  if (option && !hasSource) status = 'no_source';
  else if (option && query.isError) status = 'error';
  else if (option && (query.isPending || query.isFetching) && !query.data) status = 'loading';
  else if (option) status = 'ready';

  const note = status === 'ready' ? (query.data?.note ?? null) : null;
  return { code, option, status, readings, summary, note, select, retry };
}
