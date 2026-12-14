import { MapPin, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import styles from '../DiscoveryMap.module.css';
import {
  getNonprofitInitials,
  getNonprofitLogo,
  getNonprofitPlace,
  isNonprofitVerified,
} from '../utils';
import { getDiscoveryCategoryColor } from '../utils/categoryCatalog';
import { getDiscoveryCategoryTag } from '../utils/categoryTag';
import type { DiscoveryNonprofit } from '../types';
import { OrgLogo } from '@components/ui';

interface DiscoverySearchResultsProps {
  results: DiscoveryNonprofit[];
  /** Full match count, so the panel can say how many it is not showing. */
  totalCount: number;
  onSelect: (nonprofit: DiscoveryNonprofit) => void;
}

/**
 * The list of what a query actually matched, hung under the search pill.
 *
 * Search used to report a count in the sidebar footer and nothing else. Because the
 * canvas only mounts pins inside the current viewport, a match on the far side of the
 * globe was invisible, and the honest read of the screen was that search was broken.
 * This panel is the missing evidence: every match is named, placed, and clickable.
 */
export function DiscoverySearchResults({
  results,
  totalCount,
  onSelect,
}: DiscoverySearchResultsProps) {
  const { t } = useTranslation('mapChrome');
  const overflow = Math.max(0, totalCount - results.length);

  return (
    <div
      className={`${styles.searchResults} discoveryGlassPanel`}
      role="listbox"
      aria-label={t('results.aria')}
    >
      {results.length === 0 ? (
        <p className={styles.searchResultsEmpty}>{t('results.empty')}</p>
      ) : (
        results.map((nonprofit) => {
          const logo = getNonprofitLogo(nonprofit);
          const tint = getDiscoveryCategoryColor(nonprofit.category);
          return (
            <button
              key={nonprofit.id}
              type="button"
              role="option"
              aria-selected={false}
              className={styles.searchResultRow}
              onClick={() => onSelect(nonprofit)}
            >
              <span className={styles.searchResultFace} style={{ borderColor: tint }}>
                {/* Hotlinked from the org's own site in almost every case, so a
                    dead URL falls back to the category tag, not a broken glyph. */}
                <OrgLogo
                  src={logo}
                  alt=""
                  fallback={
                    getDiscoveryCategoryTag(nonprofit.category) ||
                    getNonprofitInitials(nonprofit.name)
                  }
                  fallbackStyle={{ color: tint }}
                />
              </span>
              <span className={styles.searchResultText}>
                <span className={styles.searchResultName}>
                  {nonprofit.name}
                  {isNonprofitVerified(nonprofit) ? (
                    <ShieldCheck size={12} aria-label={t('hoverCard.verified')} />
                  ) : null}
                </span>
                <span className={styles.searchResultPlace}>
                  <MapPin size={10} aria-hidden />
                  {getNonprofitPlace(nonprofit)}
                </span>
              </span>
            </button>
          );
        })
      )}

      {overflow > 0 ? (
        <p className={styles.searchResultsOverflow}>{t('results.more', { count: overflow })}</p>
      ) : null}
    </div>
  );
}
