import React from 'react';
import { SETTINGS_THEME as T } from './settingsTheme';

export type SettingsSectionProps = {
  title?: string;
  description?: React.ReactNode;
  /** Trailing controls aligned with the section title (e.g. an Invite button). */
  actions?: React.ReactNode;
  /** Render children flush, without the card chrome (for panels with their own surfaces). */
  bare?: boolean;
  id?: string;
  children: React.ReactNode;
};

/**
 * Content-pane section: a sentence-case header + a hairline card on the warm
 * paper canvas. The unit of a settings page.
 */
export const SettingsSection: React.FC<SettingsSectionProps> = ({
  title,
  description,
  actions,
  bare = false,
  id,
  children,
}) => (
  <section id={id} style={{ fontFamily: T.font }}>
    {(title || description || actions) && (
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '1rem',
          marginBottom: '0.85rem',
        }}
      >
        <div style={{ minWidth: 0 }}>
          {title && (
            <h2
              style={{
                margin: 0,
                fontSize: '1.05rem',
                fontWeight: 600,
                letterSpacing: '-0.01em',
                color: T.ink,
              }}
            >
              {title}
            </h2>
          )}
          {description && (
            <p
              style={{
                margin: '0.25rem 0 0',
                fontSize: '0.82rem',
                lineHeight: 1.5,
                color: T.muted,
              }}
            >
              {description}
            </p>
          )}
        </div>
        {actions && <div style={{ flexShrink: 0 }}>{actions}</div>}
      </div>
    )}
    {bare ? (
      children
    ) : (
      <div
        style={{
          background: T.card,
          border: `1px solid ${T.borderSubtle}`,
          borderRadius: 14,
          boxShadow: T.shadowSoft,
          overflow: 'hidden',
        }}
      >
        {children}
      </div>
    )}
  </section>
);
