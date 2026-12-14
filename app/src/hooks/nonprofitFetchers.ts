import {
  fetchNonprofitMapPage,
  getNonprofitById,
  listCuratedHomepageNonprofits,
  NONPROFIT_MAP_PAGE_SIZE,
} from '@api';
import { transformNonprofit, isValidNonprofit, processNonprofitRows } from './nonprofitTransform';

const TIER_PHASES: Array<{
  label: string;
  operatingScales?: ('global' | 'national' | 'regional' | 'local')[];
  includeNullOperatingScale?: boolean;
}> = [
  { label: 'global', operatingScales: ['global'] },
  { label: 'national', operatingScales: ['national'] },
  { label: 'regional', operatingScales: ['regional'] },
  { label: 'local + unclassified', operatingScales: ['local'], includeNullOperatingScale: true },
];

/**
 * Stream nonprofits by operating-scale tier; updates React Query cache after
 * each page so the map paints progressively. Sequence: global → national →
 * regional → local + null. Tier-rows preserve the in-tier ordering from
 * fetchNonprofitMapPage (is_priority, quality_score, name).
 */
export async function fetchNonprofitsIncremental(
  onPage: (accumulated: ReturnType<typeof processNonprofitRows>) => void,
  signal?: AbortSignal,
) {
  const accumulated: ReturnType<typeof processNonprofitRows> = [];

  for (const phase of TIER_PHASES) {
    let from = 0;
    let pageSize = NONPROFIT_MAP_PAGE_SIZE;
    let consecutiveErrors = 0;
    const MAX_CONSECUTIVE_ERRORS = 2;
    let phaseRowCount = 0;

    while (consecutiveErrors < MAX_CONSECUTIVE_ERRORS) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      try {
        const page = await fetchNonprofitMapPage(from, pageSize, {
          operatingScales: phase.operatingScales,
          includeNullOperatingScale: phase.includeNullOperatingScale,
        });
        consecutiveErrors = 0;
        const rows = page ?? [];
        if (rows.length > 0) {
          accumulated.push(...processNonprofitRows(rows));
          onPage([...accumulated]);
          phaseRowCount += rows.length;
        }

        if (rows.length < pageSize) {
          console.info(`✅ Map feed [${phase.label}]: ${phaseRowCount} rows`);
          break;
        }

        from += pageSize;
        // Yield so the map can render this batch before the next request.
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        });
      } catch (error) {
        consecutiveErrors++;
        const message = error instanceof Error ? error.message : String(error);
        console.warn(
          `Map nonprofit page [${phase.label}] failed (${consecutiveErrors}/${MAX_CONSECUTIVE_ERRORS}):`,
          message,
        );

        if (pageSize > 100 && consecutiveErrors >= 1) {
          pageSize = 100;
          console.info('📉 Reducing nonprofit page size to 100');
          consecutiveErrors = 0;
          continue;
        }

        if (accumulated.length > 0) {
          console.warn(`⚠️ Returning ${accumulated.length} nonprofits after partial load`);
          return accumulated;
        }

        throw error;
      }
    }
  }

  console.info(`✅ Map feed: ${accumulated.length} US nonprofits loaded (tier-priority order)`);
  return accumulated;
}

/**
 * Fetch a small curated set for the homepage's first paint. Same quality
 * filters + transform pipeline as `fetchNonprofitsIncremental`, but capped to
 * ~60 rows so the network round-trip is sub-second.
 */
export const fetchFastHomepageNonprofits = async () => {
  // 25 markers feels intentional and ships fast. Combined with sequential
  // 1-by-1 mount on the hero (~500ms cadence), the full reveal lands in
  // ~12s — savored, not snapped.
  const data = await listCuratedHomepageNonprofits(25);
  return data
    .filter(isValidNonprofit)
    .map(transformNonprofit)
    .filter((np) => np.coordinates !== null);
};

/**
 * Fetch single nonprofit by ID
 */
export const fetchNonprofitById = async (id) => {
  const data = await getNonprofitById(id);
  return transformNonprofit(data);
};

/**
 * Hook: Get all nonprofits with caching and automatic recovery
 *
 * Enhanced with connection resilience:
 * - Uses localStorage cache as initial data for instant display
 * - Automatically refetches when connection is restored
 * - Never shows errors if cached data is available
 */
