import React from 'react';
import { SETTINGS_THEME as T } from '../../shell/settingsTheme';

export type SettingsTabItem = { id: string; label: string };

export type SettingsTabListProps = {
  tabs: readonly SettingsTabItem[];
  activeId: string;
  onChange: (id: string) => void;
};

/**
 * Segmented settings tabs, painted from the settings tokens.
 *
 * These were the `ml-glass-cta--gold-light` / `--ghost-nav-light` marketing
 * variants. Both pin `color: #111827` because they were written for the vellum
 * nav row, and Settings is not on one: inside the workspace the evening scene
 * puts them on a near-black canvas, where the ACTIVE tab was near-black ink on
 * a dim gold pane and effectively unreadable. The `--dark` variants would just
 * invert the same problem in the morning. Tokens flip with the scene, so one
 * set of rules is right in both.
 */
export const SettingsTabList = ({ tabs, activeId, onChange }: SettingsTabListProps) => (
  <div
    role="tablist"
    aria-label="Settings sections"
    style={{
      display: 'flex',
      flexWrap: 'wrap',
      gap: 4,
      padding: 4,
      background: T.surface,
      borderRadius: 14,
      border: `1px solid ${T.borderSubtle}`,
    }}
  >
    {tabs.map((tab) => {
      const active = tab.id === activeId;
      return (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(tab.id)}
          style={{
            fontFamily: T.font,
            fontSize: '0.78rem',
            fontWeight: 700,
            letterSpacing: '0.01em',
            padding: '0.45rem 0.85rem',
            borderRadius: 10,
            cursor: 'pointer',
            color: active ? T.gold : T.muted,
            background: active ? T.goldSoft : 'transparent',
            border: `1px solid ${active ? T.gold : 'transparent'}`,
            transition: 'background 160ms ease, color 160ms ease, border-color 160ms ease',
          }}
        >
          {tab.label}
        </button>
      );
    })}
  </div>
);
