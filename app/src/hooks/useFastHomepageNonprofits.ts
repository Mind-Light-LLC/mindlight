import { useQuery } from '@tanstack/react-query';
import { CURATED_HOMEPAGE_NONPROFITS } from '../data/curatedHomepageNonprofits';
import { transformNonprofit, isValidNonprofit } from './nonprofitTransform';
import { fetchFastHomepageNonprofits } from './nonprofitFetchers';
import { QUERY_KEYS } from './useNonprofits';

/**
 * Static-bundled curated dataset -> React Query placeholderData.
 *
 * The 25 priority nonprofits live inside the JS bundle (see
 * `src/data/curatedHomepageNonprofits.ts`, regenerated via
 * `npm run generate:homepage-curated`). Kept in its own module so
 * eager importers of `useNonprofits` do not pull the curated JSON
 * into `index.js`.
 */
const STATIC_CURATED_INITIAL_DATA = CURATED_HOMEPAGE_NONPROFITS.filter(isValidNonprofit)
  .map(transformNonprofit)
  .filter((np) => np.coordinates !== null);

/**
 * Hook: Fast curated subset for the homepage's first paint.
 *
 * Returns the top ~25 nonprofits by `is_priority` + `quality_score`. Bundled
 * data (`placeholderData`) renders instantly; the network fetch refreshes in
 * the background and `useProgressiveNonprofits` takes over with the full set.
 */
export const useFastHomepageNonprofits = (options: { enabled?: boolean } = {}) => {
  const { enabled = true } = options;
  return useQuery({
    queryKey: QUERY_KEYS.fastHomepageNonprofits,
    queryFn: fetchFastHomepageNonprofits,
    enabled,
    staleTime: 10 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    retry: 2,
    networkMode: 'offlineFirst',
    placeholderData:
      STATIC_CURATED_INITIAL_DATA.length > 0 ? STATIC_CURATED_INITIAL_DATA : undefined,
  });
};
