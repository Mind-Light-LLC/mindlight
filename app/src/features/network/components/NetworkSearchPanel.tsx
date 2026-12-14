import React, { useMemo, useState } from 'react';
import { AlertCircle, BadgeCheck, Building2, FolderLock, Globe, Mail, Search } from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import styles from './networkWave1.module.css';

export type NetworkStakeholderKind = 'nonprofit' | 'foundation' | 'corporation';

export type NetworkStakeholderFilter = 'all' | NetworkStakeholderKind;

export type NetworkSearchSourceTier = 'on_platform' | 'directory_990' | 'web_enrichment';

export interface NetworkSearchResultItem {
  id: string;
  name: string;
  stakeholderKind: NetworkStakeholderKind;
  sourceTier: NetworkSearchSourceTier;
  onPlatformVerified: boolean;
  location?: string | null;
  ein?: string | null;
  summary?: string | null;
  contactEmail?: string | null;
}

export interface NetworkSearchPanelProps {
  results: readonly NetworkSearchResultItem[];
  initialQuery?: string;
  initialStakeholder?: NetworkStakeholderFilter;
  initialVerifiedOnly?: boolean;
  isLoading?: boolean;
  errorMessage?: string | null;
  onSearchChange?: (params: {
    query: string;
    stakeholder: NetworkStakeholderFilter;
    verifiedOnly: boolean;
  }) => void;
  onRequestDataRoom: (item: NetworkSearchResultItem) => void;
  onSendWarmIntro: (item: NetworkSearchResultItem) => void;
  onRetry?: () => void;
}

const STAKEHOLDER_FILTERS: ReadonlyArray<{
  value: NetworkStakeholderFilter;
  label: string;
}> = [
  { value: 'all', label: 'All' },
  { value: 'nonprofit', label: 'Nonprofits' },
  { value: 'foundation', label: 'Foundations' },
  { value: 'corporation', label: 'Corporations' },
];

const SOURCE_BADGE_META: Readonly<
  Record<
    NetworkSearchSourceTier,
    { label: string; className: string; kind: 'verified' | 'directory' | 'web' }
  >
> = {
  on_platform: {
    label: 'Verified on Mind Light',
    className: styles.badgeVerified,
    kind: 'verified',
  },
  directory_990: {
    label: 'IRS 990 / Scout',
    className: styles.badgeDirectory,
    kind: 'directory',
  },
  web_enrichment: {
    label: 'Web',
    className: styles.badgeWeb,
    kind: 'web',
  },
};

const STAKEHOLDER_LABELS: Readonly<Record<NetworkStakeholderKind, string>> = {
  nonprofit: 'Nonprofit',
  foundation: 'Foundation',
  corporation: 'Corporation',
};

function renderSourceIcon(kind: 'verified' | 'directory' | 'web'): React.ReactElement {
  if (kind === 'verified') return <BadgeCheck size={12} aria-hidden="true" />;
  if (kind === 'directory') return <Building2 size={12} aria-hidden="true" />;
  return <Globe size={12} aria-hidden="true" />;
}

export const NetworkSearchPanel: React.FC<NetworkSearchPanelProps> = ({
  results,
  initialQuery = '',
  initialStakeholder = 'all',
  initialVerifiedOnly = false,
  isLoading = false,
  errorMessage = null,
  onSearchChange,
  onRequestDataRoom,
  onSendWarmIntro,
  onRetry,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [stakeholder, setStakeholder] = useState<NetworkStakeholderFilter>(initialStakeholder);
  const [verifiedOnly, setVerifiedOnly] = useState(initialVerifiedOnly);

  const emitChange = (
    nextQuery: string,
    nextStakeholder: NetworkStakeholderFilter,
    nextVerifiedOnly: boolean,
  ): void => {
    onSearchChange?.({
      query: nextQuery,
      stakeholder: nextStakeholder,
      verifiedOnly: nextVerifiedOnly,
    });
  };

  const handleQueryChange = (value: string): void => {
    setQuery(value);
    emitChange(value, stakeholder, verifiedOnly);
  };

  const handleStakeholderSelect = (value: NetworkStakeholderFilter): void => {
    setStakeholder(value);
    emitChange(query, value, verifiedOnly);
  };

  const handleVerifiedToggle = (checked: boolean): void => {
    setVerifiedOnly(checked);
    emitChange(query, stakeholder, checked);
  };

  const visibleResults = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return results.filter((item) => {
      if (stakeholder !== 'all' && item.stakeholderKind !== stakeholder) {
        return false;
      }
      if (verifiedOnly && !item.onPlatformVerified) {
        return false;
      }
      if (!needle) {
        return true;
      }
      const haystack = [item.name, item.location ?? '', item.ein ?? '', item.summary ?? '']
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [query, results, stakeholder, verifiedOnly]);

  return (
    <section className={styles.panel} aria-label="Unified network search">
      <div className={styles.header}>
        <div className={styles.headingGroup}>
          <h2 className={styles.title}>Network Search</h2>
          <p className={styles.subtitle}>
            Search verified Mind Light organizations, IRS 990 directory records, and web results in
            one place.
          </p>
        </div>
      </div>

      <div className={styles.searchBar}>
        <div className={styles.inputWrap}>
          <Search size={16} className={styles.inputIcon} aria-hidden="true" />
          <input
            type="search"
            className={styles.inputWithIcon}
            value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
            placeholder="Search nonprofits, foundations, corporations, or EIN..."
            aria-label="Search organizations"
          />
        </div>
      </div>

      <div className={styles.controlsRow}>
        <div className={styles.filterGroup} role="group" aria-label="Stakeholder filter">
          {STAKEHOLDER_FILTERS.map((option) => {
            const active = stakeholder === option.value;
            return (
              <button
                key={option.value}
                type="button"
                className={active ? styles.filterPillActive : styles.filterPill}
                aria-pressed={active}
                onClick={() => handleStakeholderSelect(option.value)}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <label className={styles.toggleLabel}>
          <Checkbox
            checked={verifiedOnly}
            onChange={(event) => handleVerifiedToggle(event.target.checked)}
          />
          <span>On-Platform Verified</span>
        </label>
      </div>

      {errorMessage ? (
        <div className={styles.errorBox} role="alert">
          <div className={styles.titleRow}>
            <AlertCircle size={16} aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
          {onRetry ? (
            <button type="button" className={styles.secondaryBtn} onClick={onRetry}>
              Retry
            </button>
          ) : null}
        </div>
      ) : null}

      {isLoading ? (
        <div className={styles.stateBox} role="status" aria-live="polite">
          Searching Mind Light verified records, IRS 990 directory, and web sources...
        </div>
      ) : visibleResults.length === 0 ? (
        <div className={styles.stateBox} role="status">
          <strong>No matching organizations found.</strong>
          <span>Try broadening your search terms or clearing the stakeholder filters.</span>
        </div>
      ) : (
        <ul className={styles.list}>
          {visibleResults.map((item) => {
            const badge = SOURCE_BADGE_META[item.sourceTier];
            return (
              <li key={item.id} className={styles.card}>
                <div className={styles.cardMain}>
                  <div className={styles.titleRow}>
                    <span className={styles.cardTitle}>{item.name}</span>
                    <span className={badge.className}>
                      {renderSourceIcon(badge.kind)}
                      {badge.label}
                    </span>
                    <span className={styles.badge}>{STAKEHOLDER_LABELS[item.stakeholderKind]}</span>
                  </div>
                  {item.location || item.ein ? (
                    <p className={styles.metaText}>
                      {[item.location, item.ein ? `EIN ${item.ein}` : null]
                        .filter(Boolean)
                        .join(' | ')}
                    </p>
                  ) : null}
                  {item.summary ? <p className={styles.metaText}>{item.summary}</p> : null}
                </div>

                <div className={styles.cardActions}>
                  {item.onPlatformVerified ? (
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onClick={() => onRequestDataRoom(item)}
                    >
                      <FolderLock size={14} aria-hidden="true" />
                      <span>Request Data Room</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => onSendWarmIntro(item)}
                    >
                      <Mail size={14} aria-hidden="true" />
                      <span>Send Warm Intro</span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
