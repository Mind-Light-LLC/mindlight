import { isMapWorldwideNonprofitsEnabled } from '@lib/mapNonprofitFeed';
import { i18n } from '@/i18n';

export const DISCOVERY_US_COVERAGE_MAP_HINT =
  'US-only feed—set VITE_MAP_WORLDWIDE_NONPROFITS=true (or remove =false) and restart dev.';

export const DISCOVERY_US_COVERAGE_HERO_HINT =
  'Pins span the map globally—rich profiles focus on United States nonprofits for now.';

export const DISCOVERY_WORLDWIDE_HERO_HINT =
  'Explore organizations worldwide—profile depth varies by region.';

export const DISCOVERY_GLOBAL_TIER_MAP_HINT =
  'Global partners shown for exploration, full profiles expanding over time.';

/**
 * Map-footer copy hint per coverage + tier. Returns empty string for the
 * default worldwide path so the consuming components render no footer.
 * Only the US-only dev warning and the explicit global-tier exploration
 * hint surface a string.
 */
export function discoveryMapCoverageHint(densityTier: string): string {
  if (!isMapWorldwideNonprofitsEnabled()) return DISCOVERY_US_COVERAGE_MAP_HINT;
  // The user-facing global-tier hint is externalized to the mapChrome i18n
  // namespace; consumers use useTranslation so it re-renders with the locale.
  if (densityTier === 'global') return i18n.t('coverage.globalTier', { ns: 'mapChrome' });
  return '';
}

export function discoveryHeroCoverageHint(): string {
  if (isMapWorldwideNonprofitsEnabled()) return DISCOVERY_WORLDWIDE_HERO_HINT;
  return DISCOVERY_US_COVERAGE_HERO_HINT;
}
