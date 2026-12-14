import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { PHIL_PAGE_TABS, nextPhilPageTab, type PhilPageTabId } from './philPageTabModel';
import styles from './philPage.module.css';

export const philTabId = (tab: PhilPageTabId) => `phil-page-tab-${tab}`;
export const philPanelId = (tab: PhilPageTabId) => `phil-page-panel-${tab}`;

/**
 * The page's secondary pills: a WAI-ARIA tablist with roving focus, so Tab
 * lands on the active pill and the arrow keys, Home and End move between them.
 */
export function PhilPageTabs({
  active,
  onSelect,
}: {
  active: PhilPageTabId;
  onSelect: (tab: PhilPageTabId) => void;
}) {
  const refs = useRef(new Map<PhilPageTabId, HTMLButtonElement>());
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = nextPhilPageTab(active, event.key);
    if (!next) return;
    event.preventDefault();
    onSelect(next);
    refs.current.get(next)?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label="Phil sections"
      className={styles.tabs}
      onKeyDown={onKeyDown}
      data-testid="phil-page-tabs"
    >
      {PHIL_PAGE_TABS.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(node) => {
              if (node) refs.current.set(tab.id, node);
              else refs.current.delete(tab.id);
            }}
            type="button"
            role="tab"
            id={philTabId(tab.id)}
            aria-selected={selected}
            aria-controls={philPanelId(tab.id)}
            tabIndex={selected ? 0 : -1}
            className={styles.tab}
            onClick={() => onSelect(tab.id)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

/** The region a pill controls. Only the active one is rendered. */
export function PhilTabPanel({ tab, children }: { tab: PhilPageTabId; children: ReactNode }) {
  return (
    <div
      role="tabpanel"
      id={philPanelId(tab)}
      aria-labelledby={philTabId(tab)}
      className={styles.panelStack}
      data-testid={`phil-page-panel-${tab}`}
    >
      {children}
    </div>
  );
}
