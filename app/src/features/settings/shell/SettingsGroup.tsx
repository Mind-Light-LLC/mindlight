import React from 'react';
import { SETTINGS_THEME as T, SETTINGS_TYPE as TY } from './settingsTheme';

/* ═══════════════════════════════════════════════════════════════════════════
   SETTINGS GROUP

   A titled group of related rows. This is the unit a Settings page is built
   from, and it replaces "one big card with a form dumped inside it".

   Why it exists. Every panel was inventing its own container, and most of them
   painted an opaque pure-white plate, with near-white fields inside it. The
   workspace canvas underneath is warm paper in the morning scene and near
   black in the evening one, so that plate is a white window pasted onto the
   page rather than a surface belonging to it. Founder note, 2026-08-13: "make
   this feel more professional and built into the window without the white
   boundary behind it."

   The fix is not a warmer white. It is that MOST settings content should not
   sit on a raised surface at all. `tone="plain"` is the default: rows sit
   directly on the canvas, separated by hairlines, the way macOS System
   Settings and Linear all do it. A raised surface is reserved for
   content that is genuinely a distinct object (a connected integration, a
   plan card), where the border is carrying real meaning.
   ═══════════════════════════════════════════════════════════════════════════ */

export type SettingsGroupTone =
  /** Rows on the canvas, hairline-separated. The default, and what "built in" means. */
  | 'plain'
  /** A raised, hairline-bordered surface. For a discrete object, not for a form. */
  | 'raised';

export type SettingsGroupProps = {
  title?: string;
  description?: React.ReactNode;
  /** Trailing control aligned with the group title (e.g. "Add channel"). */
  actions?: React.ReactNode;
  tone?: SettingsGroupTone;
  /** Drop the internal padding, for a child that paints its own edge to edge. */
  flush?: boolean;
  id?: string;
  children: React.ReactNode;
};

export const SettingsGroup: React.FC<SettingsGroupProps> = ({
  title,
  description,
  actions,
  tone = 'plain',
  flush = false,
  id,
  children,
}) => {
  const raised = tone === 'raised';

  return (
    <section id={id} style={{ fontFamily: T.font }}>
      {(title || description || actions) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '1rem',
            marginBottom: '0.6rem',
          }}
        >
          <div style={{ minWidth: 0 }}>
            {title && <h3 style={{ margin: 0, ...TY.group, color: T.ink }}>{title}</h3>}
            {description && (
              <p style={{ margin: '0.2rem 0 0', ...TY.caption, color: T.muted, maxWidth: '68ch' }}>
                {description}
              </p>
            )}
          </div>
          {actions && <div style={{ flexShrink: 0 }}>{actions}</div>}
        </div>
      )}

      <div
        style={{
          // The whole point: `plain` has NO fill. The group is legible from its
          // hairline top border and the dividers between its rows, so the
          // workspace canvas shows through and the panel reads as part of the
          // window rather than a card laid over it.
          background: raised ? T.card : 'transparent',
          border: raised ? `1px solid ${T.borderSubtle}` : 'none',
          borderTop: raised ? `1px solid ${T.borderSubtle}` : `1px solid ${T.divider}`,
          borderRadius: raised ? T.radiusGroup : 0,
          boxShadow: raised ? T.shadowSoft : 'none',
          overflow: raised ? 'hidden' : 'visible',
          padding: flush ? 0 : undefined,
        }}
      >
        {children}
      </div>
    </section>
  );
};

/* ═══════════════════════════════════════════════════════════════════════════
   SETTINGS ROW

   One setting: what it is on the left, the control on the right. Rows stack
   inside a group and carry the hairline between them, so a group of six reads
   as one object with six lines rather than six floating boxes.
   ═══════════════════════════════════════════════════════════════════════════ */

export const SettingsRowContext = React.createContext(false);

export type SettingsRowProps = {
  label?: React.ReactNode;
  description?: React.ReactNode;
  /** The control. Right-aligned on wide rows, below the label when `stack`. */
  control?: React.ReactNode;
  /**
   * Put the control on its own line under the label. Correct for anything the
   * user types into: a text field squeezed into a right-hand column is the
   * single most common way a settings page stops being usable at tablet width.
   */
  stack?: boolean;
  /** Leading glyph, sized and coloured by the row. */
  icon?: React.ReactNode;
  /** Suppress the top hairline (the group's own border already draws it). */
  first?: boolean;
  /** Vertical alignment of label and control on non-stacked rows. Defaults to `center`. */
  align?: 'center' | 'start';
  htmlFor?: string;
};

export const SettingsRow: React.FC<SettingsRowProps> = ({
  label,
  description,
  control,
  stack = false,
  icon,
  first = false,
  align = 'center',
  htmlFor,
}) => (
  <div
    style={{
      display: 'flex',
      flexDirection: stack ? 'column' : 'row',
      alignItems: stack ? 'stretch' : align === 'start' ? 'flex-start' : 'center',
      justifyContent: 'space-between',
      gap: stack ? '0.5rem' : '1.5rem',
      padding: '0.95rem 0',
      borderTop: first ? 'none' : `1px solid ${T.divider}`,
    }}
  >
    <div style={{ display: 'flex', gap: '0.65rem', minWidth: 0, alignItems: 'flex-start' }}>
      {icon && (
        <span
          aria-hidden
          style={{ color: T.muted, flexShrink: 0, marginTop: 1, display: 'inline-flex' }}
        >
          {icon}
        </span>
      )}
      <div style={{ minWidth: 0 }}>
        {label && (
          <label
            htmlFor={htmlFor}
            style={{
              display: 'block',
              ...TY.label,
              color: T.ink,
              cursor: htmlFor ? 'pointer' : undefined,
            }}
          >
            {label}
          </label>
        )}
        {description && (
          <p style={{ margin: '0.15rem 0 0', ...TY.caption, color: T.muted, maxWidth: '62ch' }}>
            {description}
          </p>
        )}
      </div>
    </div>
    {control && (
      <SettingsRowContext.Provider value={true}>
        <div style={{ flexShrink: stack ? undefined : 0, minWidth: 0 }}>{control}</div>
      </SettingsRowContext.Provider>
    )}
  </div>
);
