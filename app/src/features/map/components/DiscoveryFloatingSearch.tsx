import { Search, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useVoiceDictation, VoiceMicButton, isVoiceDictationEnabled } from '@features/voice';
import styles from '../DiscoveryMap.module.css';
import { isQuestionShaped } from '../utils/isQuestionShaped';
import {
  DISCOVERY_LENS_FILTER_ID,
  DISCOVERY_LENS_RIM_MASK,
  resolveDiscoveryLensMode,
} from '../utils/lensRefraction';
import type { DiscoveryMapFilters, DiscoveryNonprofit } from '../types';
import { DiscoverySearchResults } from './DiscoverySearchResults';

/** How many matches the dropdown names before it defers to the map. */
const RESULT_PREVIEW_LIMIT = 6;

/**
 * The lens the pill's backdrop is seen through (`.floatingSearch[data-lens="refract"]
 * .searchPill` in the stylesheet). Long, low-frequency noise so the labels behind the
 * pill stretch in slow waves rather than shimmer; the rim mask confines the stretch to
 * the edge so the visitor's own typing sits over an undistorted centre. Alpha is forced
 * to 1 and the filter runs in sRGB so 0.5 stays the "no displacement" neutral point.
 * Mounted only when the engine will render it (see utils/lensRefraction.ts).
 */
function DiscoveryLensDefs() {
  return (
    <svg className={styles.lensDefs} aria-hidden focusable="false" width="0" height="0">
      <defs>
        <filter
          id={DISCOVERY_LENS_FILTER_ID}
          x="0"
          y="0"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.0055 0.012"
            numOctaves="2"
            seed="11"
            result="noise"
          />
          <feColorMatrix
            in="noise"
            type="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0 1"
            result="opaqueNoise"
          />
          <feGaussianBlur in="opaqueNoise" stdDeviation="1.6" result="softNoise" />
          <feImage href={DISCOVERY_LENS_RIM_MASK} preserveAspectRatio="none" result="rim" />
          <feComposite
            in="softNoise"
            in2="rim"
            operator="arithmetic"
            k1="1"
            k2="0"
            k3="-0.5"
            k4="0.5"
            result="lens"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="lens"
            scale="34"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}

interface DiscoveryFloatingSearchProps {
  filters: DiscoveryMapFilters;
  onUpdateFilter: <K extends keyof DiscoveryMapFilters>(
    key: K,
    value: DiscoveryMapFilters[K],
  ) => void;
  /** Phase 11 — fired when the user clicks the "Ask Phil" affordance. */
  onAskPhil?: (query: string) => void;
  /** Current keyword matches, already filtered and priority-sorted by the model. */
  results?: DiscoveryNonprofit[];
  /** Open one match: fly the camera to it and open its profile. */
  onSelectResult?: (nonprofit: DiscoveryNonprofit) => void;
  /** Enter on a keyword query: frame every match on the globe. */
  onFocusResults?: () => void;
  /** Add-a-nonprofit trigger, rendered inline beside the pill. */
  addAction?: ReactNode;
}

export function DiscoveryFloatingSearch({
  filters,
  onUpdateFilter,
  onAskPhil,
  results = [],
  onSelectResult,
  onFocusResults,
  addAction,
}: DiscoveryFloatingSearchProps) {
  const { t } = useTranslation('mapChrome');
  const showAskPhil = isQuestionShaped(filters.query);
  const [isOpen, setIsOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  // Single search input only (per discovery-map rules): the mic is an affordance
  // on the existing pill. A spoken sentence lands in the input and, when it is
  // a question, goes to Phil on its own; a spoken keyword stays a filter.
  const dictation = useVoiceDictation((text) => {
    const next = filters.query ? `${filters.query} ${text}`.trim() : text;
    onUpdateFilter('query', next);
    if (isQuestionShaped(next)) onAskPhil?.(next);
  });
  const showMic = isVoiceDictationEnabled() && dictation.speechSupported;

  const hasQuery = filters.query.trim().length > 0;
  const showResults = hasQuery && isOpen;
  const lensMode = resolveDiscoveryLensMode();

  // Dismiss on an outside pointer press rather than on blur, so a click that
  // lands on a result is not raced by the panel unmounting under the cursor.
  useEffect(() => {
    if (!showResults) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [showResults]);

  return (
    <div
      className={styles.floatingSearch}
      aria-label={t('searchAria')}
      ref={wrapRef}
      data-lens={lensMode}
    >
      {lensMode === 'refract' ? <DiscoveryLensDefs /> : null}
      <div className={styles.searchRow}>
        <div className={styles.searchColumn}>
          <div
            className={`${styles.searchPill} ${showAskPhil ? styles.searchPillPhilActiveGlow : ''} discoveryGlassPanel discoveryGlassPill`}
          >
            <Search size={18} className={styles.searchPillIcon} aria-hidden />
            <input
              type="search"
              value={filters.query}
              placeholder={t('searchPlaceholder')}
              onFocus={() => setIsOpen(true)}
              onChange={(event) => {
                setIsOpen(true);
                onUpdateFilter('query', event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setIsOpen(false);
                  return;
                }
                if (event.key !== 'Enter') return;
                event.preventDefault();
                // Only a question goes to Phil. A keyword query stays on the map and
                // moves the camera to its own results, which is what search has to
                // mean on a globe that only mounts pins inside the viewport.
                if (showAskPhil) {
                  onAskPhil?.(filters.query);
                  return;
                }
                setIsOpen(true);
                onFocusResults?.();
              }}
            />
            {hasQuery ? (
              <button
                type="button"
                className={styles.searchPillClear}
                onClick={() => onUpdateFilter('query', '')}
                aria-label={t('clearSearch')}
              >
                <X size={14} />
              </button>
            ) : null}
            {showMic ? (
              <VoiceMicButton
                isListening={dictation.isListening}
                onClick={dictation.toggleListening}
                size={30}
                label="Search by voice"
              />
            ) : null}
            {showAskPhil ? (
              <button
                type="button"
                className={styles.searchPillPhil}
                onClick={() => onAskPhil?.(filters.query)}
                aria-label={t('askPhilAria')}
              >
                <Sparkles size={14} />
                {t('askPhil')}
              </button>
            ) : null}
          </div>

          {showResults ? (
            <DiscoverySearchResults
              results={results.slice(0, RESULT_PREVIEW_LIMIT)}
              totalCount={results.length}
              onSelect={(nonprofit) => {
                setIsOpen(false);
                onSelectResult?.(nonprofit);
              }}
            />
          ) : null}
        </div>

        {addAction}
      </div>
    </div>
  );
}
