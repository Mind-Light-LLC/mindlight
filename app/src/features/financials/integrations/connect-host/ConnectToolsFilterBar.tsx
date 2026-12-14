import React, { useRef } from 'react';
import { Check, Lock, Search, X } from 'lucide-react';
import {
  BROWSE_SEARCH_PLACEHOLDER,
  FILTER_TABS,
  principalHeaderSubtitle,
  type ConnectToolsFilterTab,
  type ConnectToolsPrincipalKind,
} from './connectToolsV8Data';
import styles from './connectToolsDrawer.module.css';

export const ConnectToolsHeader: React.FC<{
  onClose: () => void;
  principalKind?: ConnectToolsPrincipalKind | null;
}> = ({ onClose, principalKind }) => (
  <div className={styles.header} data-ph-safe="" data-ml-surface="connect_drawer">
    <div>
      <h2 className={styles.heading}>Connect your tools</h2>
      <p>{principalHeaderSubtitle(principalKind)}</p>
    </div>
    <button
      type="button"
      aria-label="Close connect tools modal"
      data-testid="connect-tools-close-btn"
      data-ml-action="connector.close"
      onClick={onClose}
      className={styles.closeBtn}
    >
      <X size={17} aria-hidden="true" />
    </button>
  </div>
);

export const ConnectToolsFooter: React.FC<{
  hasAnyConnected: boolean;
  footerText: string;
  activeView: 'tools' | 'vault';
  onToggleVault: () => void;
  onDone: () => void;
}> = ({ hasAnyConnected, footerText, activeView, onToggleVault, onDone }) => (
  <div
    className={`${styles.rowBetween} ${styles.footer}`}
    data-ph-safe=""
    data-ml-surface="connect_drawer"
  >
    <div
      data-testid="connect-tools-footer-status"
      data-synced={hasAnyConnected ? 'true' : 'false'}
      className={styles.statusRow}
    >
      {hasAnyConnected ? (
        <Check size={15} strokeWidth={2.75} aria-hidden="true" />
      ) : (
        <Lock size={13} strokeWidth={2.25} aria-hidden="true" />
      )}
      <span>{footerText}</span>
    </div>
    <div className={styles.actionsRow}>
      <button
        type="button"
        data-testid="connect-tools-open-vault-btn"
        data-ml-action="connector.toggle_vault"
        onClick={onToggleVault}
        className={styles.pillBtn}
      >
        {activeView === 'vault' ? 'All tools' : 'Credential Vault'}
      </button>
      <button
        type="button"
        data-testid="connect-tools-done-btn"
        data-ml-action="connector.done"
        data-pressed="false"
        onClick={onDone}
        className={styles.doneBtn}
      >
        Done
      </button>
    </div>
  </div>
);

interface ConnectToolsFilterBarProps {
  query: string;
  onQueryChange: (next: string) => void;
  activeFilter: ConnectToolsFilterTab;
  onFilterChange: (next: ConnectToolsFilterTab) => void;
  hidden?: boolean;
}

export const ConnectToolsFilterBar: React.FC<ConnectToolsFilterBarProps> = ({
  query,
  onQueryChange,
  activeFilter,
  onFilterChange,
  hidden = false,
}) => {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = FILTER_TABS.length;
    const moves: Record<string, number> = {
      ArrowRight: (index + 1) % count,
      ArrowLeft: (index - 1 + count) % count,
      Home: 0,
      End: count - 1,
    };
    const next = moves[event.key];
    if (next !== undefined) {
      event.preventDefault();
      onFilterChange(FILTER_TABS[next].id);
      tabRefs.current[next]?.focus();
    }
  };

  return (
    <div className={styles.stack} hidden={hidden} style={hidden ? { display: 'none' } : undefined}>
      <div className={styles.searchWrap}>
        <Search size={14} className={styles.searchIcon} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={BROWSE_SEARCH_PLACEHOLDER}
          aria-label="Search integrations"
          data-testid="connect-tools-search"
          className={styles.searchInput}
        />
      </div>
      <div
        className={styles.filterList}
        role="tablist"
        aria-label="Filter integrations"
        data-ph-safe=""
        data-ml-surface="connect_drawer"
      >
        {FILTER_TABS.map((tab, index) => {
          const isActive = activeFilter === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-pressed={isActive ? 'true' : 'false'}
              tabIndex={isActive ? 0 : -1}
              data-testid={`connect-tools-filter-${tab.id}`}
              data-ml-action={`connector.filter.${tab.id}`}
              onClick={() => onFilterChange(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={styles.pillBtn}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
