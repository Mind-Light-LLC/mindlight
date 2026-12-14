import {
  Building2,
  ChevronDown,
  ChevronRight,
  DollarSign,
  Film,
  HeartPulse,
  Landmark,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '@features/language-switcher';
import styles from '../DiscoveryMap.module.css';
import { MIND_LIGHT_MARKER_LOGO } from '../utils';
import { DISCOVERY_CATEGORY_CATALOG } from '../utils/categoryCatalog';
import { DISCOVERY_ORG_SIZE_OPTIONS } from '../utils/discoveryOrgSize';
import type { DiscoveryMapFilters } from '../types';
import { discoveryMapCoverageHint } from '../discoveryCoverageCopy';
import type { DiscoveryDensityTier } from '../types';

interface DiscoverySearchPanelProps {
  densityTier?: DiscoveryDensityTier;
  categories: string[];
  filters: DiscoveryMapFilters;
  resultCount: number;
  /**
   * How many of `resultCount` are actually rendered in the current window. When
   * present the footer reports both numbers, because they answer two different
   * questions and showing only the first is what made the counter read as a lie:
   * "68 matches" over a screen with twelve pins.
   */
  shownCount?: number;
  onReset: () => void;
  onUpdateFilter: <K extends keyof DiscoveryMapFilters>(
    key: K,
    value: DiscoveryMapFilters[K],
  ) => void;
  /** Phase 9 — geographic zoom dial slot. Rendered just below the brand. */
  zoomDial?: ReactNode;
}

export function DiscoverySearchPanel({
  densityTier = 'global',
  categories,
  filters,
  resultCount,
  shownCount,
  onReset,
  onUpdateFilter,
  zoomDial,
}: DiscoverySearchPanelProps) {
  const { t } = useTranslation('mapChrome');
  // The sidebar no longer renders its own search input — the floating
  // "What causes concern you?" pill above the map is the single search
  // surface so we don't ask the user to pick between two parallel inputs.

  // Phase 10 — drive the cause list from the shared catalog so colors/icons stay in lockstep
  // with the marker rings.
  const causeItems = DISCOVERY_CATEGORY_CATALOG.filter(
    (entry) => categories.length === 0 || categories.includes(entry.id),
  );

  return (
    <aside className={styles.sidebar} aria-label={t('sidebar.aria')}>
      <div className={styles.sidebarBrand}>
        <div className={styles.brandMark}>
          <img src={MIND_LIGHT_MARKER_LOGO} alt="" aria-hidden />
        </div>
        <p className={styles.brandTitle}>{t('sidebar.brand')}</p>
      </div>

      {zoomDial}

      <MenuSection label={t('filters.exploreByType')}>
        {(
          [
            ['all', 'filters.all', Building2],
            ['Foundation', 'filters.foundation', Landmark],
            ['Hospital', 'filters.hospital', HeartPulse],
          ] as Array<[string, string, LucideIcon]>
        ).map(([value, labelKey, Icon]) => (
          <MenuItem
            key={value}
            icon={Icon}
            label={t(labelKey)}
            active={filters.type === value}
            onClick={() => onUpdateFilter('type', value)}
          />
        ))}
      </MenuSection>

      <MenuSection label={t('filters.exploreByCause')}>
        <MenuItem
          icon={ShieldCheck}
          label={t('filters.all')}
          active={filters.category === 'all'}
          onClick={() => onUpdateFilter('category', 'all')}
        />
        {causeItems.map((entry) => (
          <MenuItem
            key={entry.id}
            icon={entry.icon}
            label={entry.label}
            color={entry.color}
            active={filters.category === entry.id}
            onClick={() => onUpdateFilter('category', entry.id)}
          />
        ))}
      </MenuSection>

      <MenuSection label={t('filters.organizationSize')}>
        {DISCOVERY_ORG_SIZE_OPTIONS.map(({ id, label, hint }) => (
          <MenuItem
            key={id}
            icon={DollarSign}
            label={label}
            subtitle={id === 'all' ? undefined : hint}
            active={filters.orgSize === id}
            onClick={() => onUpdateFilter('orgSize', id)}
          />
        ))}
      </MenuSection>

      <MenuSection label={t('filters.preferences')}>
        <MenuItem
          icon={ShieldCheck}
          label={t('filters.verifiedOnly')}
          active={filters.verifiedOnly}
          onClick={() => onUpdateFilter('verifiedOnly', !filters.verifiedOnly)}
        />
        <MenuItem
          icon={Film}
          label={t('filters.hasVideoStory')}
          active={filters.videoOnly}
          onClick={() => onUpdateFilter('videoOnly', !filters.videoOnly)}
        />
      </MenuSection>

      <div className={styles.sidebarFooter}>
        <div className={styles.sidebarFooterRow}>
          <span>
            {shownCount !== undefined && shownCount < resultCount
              ? t('footer.shownHere', {
                  shown: shownCount.toLocaleString(),
                  total: resultCount.toLocaleString(),
                })
              : t('footer.matches', { value: resultCount.toLocaleString() })}
          </span>
          <button type="button" onClick={onReset}>
            {t('footer.reset')}
          </button>
        </div>
        <div className={styles.sidebarLanguageRow}>
          <LanguageSwitcher variant="glassPill" />
        </div>
        {(() => {
          const hint = discoveryMapCoverageHint(densityTier);
          return hint ? <p className={styles.mapCoverageFootnoteSidebar}>{hint}</p> : null;
        })()}
      </div>
    </aside>
  );
}

function MenuSection({
  label,
  children,
  defaultOpen = true,
}: {
  label: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  return (
    <section className={`${styles.menuSection} ${isOpen ? styles.menuSectionOpen : ''}`}>
      <button
        type="button"
        className={styles.menuSectionHeader}
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
      >
        <span>{label}</span>
        {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      </button>
      {isOpen && <div className={styles.menuSectionContent}>{children}</div>}
    </section>
  );
}

function MenuItem({
  icon: Icon,
  label,
  subtitle,
  active,
  color,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  subtitle?: string;
  active: boolean;
  /** Optional category tint, used by Phase 10 catalog-driven cause items. */
  color?: string;
  onClick: () => void;
}) {
  return (
    <button
      className={`${styles.menuItem} ${active ? styles.menuItemActive : ''}`}
      type="button"
      aria-pressed={active}
      onClick={onClick}
    >
      <Icon size={14} color={color} />
      <span className={styles.menuItemText}>
        <span>{label}</span>
        {subtitle ? <span className={styles.menuItemHint}>{subtitle}</span> : null}
      </span>
    </button>
  );
}
