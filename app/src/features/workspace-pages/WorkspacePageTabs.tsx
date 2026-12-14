import type { KeyboardEvent } from 'react';
import { Pin, Plus } from 'lucide-react';
import type { SavedWorkspacePage } from './pageTypes';
import styles from './workspacePages.module.css';

interface WorkspacePageTabsProps {
  workspaceLabel: string;
  accent: string;
  pages: readonly SavedWorkspacePage[];
  selectedPageId: string | null;
  panelId: string;
  onSelect: (pageId: string | null) => void;
  onCreate: () => void;
}

function moveWithKeys(event: KeyboardEvent<HTMLDivElement>) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  if (tabs.length === 0) return;
  const current = tabs.findIndex((tab) => tab === document.activeElement);
  let next = current;
  if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = tabs.length - 1;
  else if (event.key === 'ArrowRight') next = (current + 1 + tabs.length) % tabs.length;
  else next = (current - 1 + tabs.length) % tabs.length;
  event.preventDefault();
  tabs[next].focus();
  tabs[next].click();
}

export function WorkspacePageTabs({
  workspaceLabel,
  accent,
  pages,
  selectedPageId,
  panelId,
  onSelect,
  onCreate,
}: WorkspacePageTabsProps) {
  const selectedExists =
    selectedPageId === null || pages.some((page) => page.id === selectedPageId);
  return (
    <div className={styles.tabBar}>
      <div
        className={styles.tabList}
        role="tablist"
        aria-label={`${workspaceLabel} pages`}
        onKeyDown={moveWithKeys}
      >
        <button
          type="button"
          id={`${panelId}-overview`}
          role="tab"
          aria-controls={panelId}
          aria-selected={selectedPageId === null}
          tabIndex={selectedPageId === null || !selectedExists ? 0 : -1}
          className={styles.tab}
          style={{ borderBottomColor: selectedPageId === null ? accent : 'transparent' }}
          onClick={() => onSelect(null)}
        >
          Overview
        </button>
        {pages.map((page) => {
          const selected = page.id === selectedPageId;
          return (
            <button
              key={page.id}
              type="button"
              id={`${panelId}-${page.id}`}
              role="tab"
              aria-controls={panelId}
              aria-selected={selected}
              aria-label={`${page.title}${page.pinned ? ', pinned' : ''}`}
              title={page.title}
              tabIndex={selected ? 0 : -1}
              className={styles.tab}
              style={{ borderBottomColor: selected ? accent : 'transparent' }}
              onClick={() => onSelect(page.id)}
            >
              {page.pinned ? <Pin size={13} aria-hidden="true" /> : null}
              <span className={styles.tabName}>{page.title}</span>
            </button>
          );
        })}
      </div>
      <button type="button" className={styles.newPage} onClick={onCreate}>
        <Plus size={16} aria-hidden="true" />
        New page
      </button>
    </div>
  );
}
