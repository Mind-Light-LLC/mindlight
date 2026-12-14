import { useId, useState } from 'react';
import { ChevronRight, Plus, Settings2 } from 'lucide-react';
import { accentCta } from '@styles/accentCta';
import { typography } from '@styles/tokens';
import { NextDecisionCard } from './NextDecisionCard';
import { PageOptionsDrawer } from './PageOptionsDrawer';
import { WorkspacePageTabs } from './WorkspacePageTabs';
import type { WorkspacePageShellProps } from './pageTypes';
import styles from './workspacePages.module.css';

export function WorkspacePageShell({
  workspaceLabel,
  accent,
  pages,
  selectedPageId,
  nextDecision,
  onSelectPage,
  onAddWidget,
  actions,
  children,
}: WorkspacePageShellProps) {
  const panelId = useId();
  const [drawerMode, setDrawerMode] = useState<'create' | 'manage' | null>(null);
  const savedPages =
    pages.status === 'ready' || pages.status === 'stale'
      ? [...pages.pages].sort((a, b) => Number(b.pinned) - Number(a.pinned))
      : [];
  const selected = savedPages.find((page) => page.id === selectedPageId) ?? null;
  const pagesVisible = pages.status === 'ready' || pages.status === 'stale';
  const unavailable = pagesVisible && selectedPageId !== null && !selected;
  const title = unavailable ? 'Page unavailable' : (selected?.title ?? workspaceLabel);
  const canUsePage = pagesVisible && !unavailable;
  const addPalette = accentCta(accent);
  const selectedTabId =
    selectedPageId === null ? `${panelId}-overview` : `${panelId}-${selectedPageId}`;

  return (
    <section className={styles.shell} data-testid="workspace-page-shell">
      <div className={styles.breadcrumb}>
        <span>Workspace</span>
        <ChevronRight size={14} aria-hidden="true" />
        <strong>{workspaceLabel}</strong>
      </div>
      <header className={styles.header}>
        <div className={styles.headingCopy}>
          <span className={styles.eyebrow}>{workspaceLabel} workspace</span>
          <h1 className={styles.pageTitle} style={{ fontFamily: typography.serif }}>
            {title}
          </h1>
          <p className={styles.pageSubtitle}>
            {selected
              ? 'The records and tasks your team placed on this page.'
              : 'Your current workspace view and its saved working pages.'}
          </p>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.headerTextButton}
            disabled={!canUsePage}
            onClick={() => setDrawerMode('manage')}
          >
            <Settings2 size={16} aria-hidden="true" /> Page options
          </button>
          <button
            type="button"
            className={styles.addButton}
            disabled={!canUsePage}
            onClick={onAddWidget}
            style={{
              background: addPalette?.fill ?? 'var(--ml-color-text-primary)',
              color: addPalette?.ink ?? 'var(--ml-color-bg-app)',
            }}
          >
            <Plus size={18} aria-hidden="true" /> Add widget
          </button>
        </div>
      </header>

      {pages.status === 'loading' ? (
        <p role="status" className={styles.pageState}>
          Loading workspace pages…
        </p>
      ) : pages.status === 'error' ? (
        <div role="alert" className={styles.pageState}>
          <p>Could not load workspace pages. The current page is unknown.</p>
          <button type="button" className={styles.secondaryButton} onClick={pages.retry}>
            Try again
          </button>
        </div>
      ) : (
        <>
          {pages.status === 'stale' ? (
            <div role="status" className={styles.pageState}>
              Page tabs may be out of date.
              <button type="button" className={styles.secondaryButton} onClick={pages.retry}>
                Refresh
              </button>
            </div>
          ) : null}
          <WorkspacePageTabs
            workspaceLabel={workspaceLabel}
            accent={accent}
            pages={savedPages}
            selectedPageId={selectedPageId}
            panelId={panelId}
            onSelect={onSelectPage}
            onCreate={() => setDrawerMode('create')}
          />
        </>
      )}

      {unavailable ? (
        <div role="alert" className={styles.pageState}>
          <p>This saved page is unavailable or you no longer have access to it.</p>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => onSelectPage(null)}
          >
            Open Overview
          </button>
        </div>
      ) : canUsePage ? (
        <div id={panelId} role="tabpanel" aria-labelledby={selectedTabId} className={styles.panel}>
          <NextDecisionCard accent={accent} state={nextDecision} />
          {children}
        </div>
      ) : null}

      {drawerMode ? (
        <PageOptionsDrawer
          open
          mode={drawerMode}
          page={selected}
          accent={accent}
          actions={actions}
          onClose={() => setDrawerMode(null)}
          onStartCreate={() => setDrawerMode('create')}
        />
      ) : null}
    </section>
  );
}
