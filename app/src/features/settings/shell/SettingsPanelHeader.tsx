import React from 'react';
import { SETTINGS_THEME as T, SETTINGS_TYPE as TY } from './settingsTheme';

/* ═══════════════════════════════════════════════════════════════════════════
   SETTINGS PANEL HEADER

   The one header a panel opens with: what this page is, one line on why it
   matters, and any page-level action.

   It exists to stop the doubled title. Panels were rendering a page title and
   then a `SettingsSection` whose `title` repeated it, so "Organization
   profile" appeared twice, once at 1.5rem and once at 1.05rem, with the
   description attached to the second one. The manifest's header rule is that
   the name is the one display element and never repeats inside a card.

   Panels also disagreed on size: Giving opened at 1.5rem/700, Phil AI at
   1.05rem/600. Both are now this component, so a panel cannot pick.
   ═══════════════════════════════════════════════════════════════════════════ */

export type SettingsPanelHeaderProps = {
  title: string;
  description?: React.ReactNode;
  /** Page-level control (a tab list, an "Add" button). */
  actions?: React.ReactNode;
  /** Status line rendered under the description (e.g. "Admin only"). */
  note?: React.ReactNode;
};

export const SettingsPanelHeader: React.FC<SettingsPanelHeaderProps> = ({
  title,
  description,
  actions,
  note,
}) => (
  <header
    style={{
      display: 'flex',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: '1rem',
      flexWrap: 'wrap',
      marginBottom: '1.75rem',
      fontFamily: T.font,
    }}
  >
    <div style={{ minWidth: 0 }}>
      <h2 style={{ margin: 0, ...TY.heading, color: T.ink }}>{title}</h2>
      {description && (
        <p style={{ margin: '0.3rem 0 0', ...TY.caption, color: T.muted, maxWidth: '64ch' }}>
          {description}
        </p>
      )}
      {note && <div style={{ marginTop: '0.4rem', ...TY.caption, color: T.muted }}>{note}</div>}
    </div>
    {actions && <div style={{ flexShrink: 0 }}>{actions}</div>}
  </header>
);
