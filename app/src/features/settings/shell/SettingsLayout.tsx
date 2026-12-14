import React from 'react';
import { SETTINGS_SURFACE_VARS, SETTINGS_THEME as T } from './settingsTheme';
import { SettingsNav } from './SettingsNav';
import type { SettingsNavGroup, SettingsNavItem } from './settingsNavModel';
import { useSettingsNavCollapsed } from '../hooks/useSettingsNavCollapsed';
import layout from './settingsLayout.module.css';

export type SettingsLayoutProps = {
  activePanel: string | null;
  canManage: boolean;
  onNavigate: (item: SettingsNavItem) => void;
  /** Optional nav groups override passed through to SettingsNav. */
  navGroups?: readonly SettingsNavGroup[];
  /** Organization name shown under the page title. */
  orgName?: string | null;
  /** "Ask Phil" command bar, mounted in the header. Optional during scaffold. */
  commandBar?: React.ReactNode;
  /**
   * False inside the Settings pop-up, whose own header already carries the
   * title. One labelled title per dialog; a second "Settings" heading under it
   * would read as a page pasted into a window.
   */
  showHeader?: boolean;
  children: React.ReactNode;
};

/**
 * Two-pane Settings shell: page header (title + command bar) over a left
 * navigation rail and a scrolling content pane. The rail can collapse to icons
 * only (persisted), which widens the content pane. Inherits the warm paper
 * theme from the dashboard frame.
 */
export const SettingsLayout: React.FC<SettingsLayoutProps> = ({
  activePanel,
  canManage,
  onNavigate,
  navGroups,
  orgName,
  commandBar,
  showHeader = true,
  children,
}) => {
  const { collapsed, toggle } = useSettingsNavCollapsed();

  return (
    <div
      style={{
        ...SETTINGS_SURFACE_VARS,
        background: T.canvas,
        fontFamily: T.font,
        color: T.ink,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
      }}
    >
      {showHeader ? (
        <header
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
            padding: '0 0 1.1rem',
            flexShrink: 0,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h1
              style={{
                margin: 0,
                fontSize: '1.4rem',
                fontWeight: 600,
                letterSpacing: '-0.02em',
                color: T.ink,
              }}
            >
              Settings
            </h1>
            {orgName && (
              <div style={{ marginTop: '0.15rem', fontSize: '0.8rem', color: T.muted }}>
                {orgName}
              </div>
            )}
          </div>
          {commandBar && (
            <div style={{ flex: '1 1 280px', maxWidth: 440, minWidth: 240 }}>{commandBar}</div>
          )}
        </header>
      ) : null}

      <div className={layout.row}>
        <aside className={collapsed ? layout.railCollapsed : layout.rail}>
          <SettingsNav
            activePanel={activePanel}
            canManage={canManage}
            onNavigate={onNavigate}
            groups={navGroups}
            collapsed={collapsed}
            onToggleCollapsed={toggle}
          />
        </aside>
        <main className={layout.content}>{children}</main>
      </div>
    </div>
  );
};
