import React, { useId, useState } from 'react';
import { SETTINGS_THEME as T, SETTINGS_TYPE as TY } from './settingsTheme';

/* ═══════════════════════════════════════════════════════════════════════════
   SETTINGS FIELD

   The one text input every Settings panel uses.

   It replaced the public-profile editor's `FormField`, which pinned the bright
   brand gold as its focus colour, a mid grey for its label, white and
   near-white for its two fill states, and a neutral-black alpha for its border.
   Five light literals in one control, which is why the fields in the
   Organization profile screenshot read as near-white boxes on a white plate:
   the control had no way to know the scene had moved. That editor was deleted
   with the rest of its subtree on 2026-08-14; this is the only field control in
   Settings now.

   Every value here is a token that resolves in both scene arms. The control is
   otherwise deliberately plain: one border, one focus ring, no inner shadow,
   no gradient, no transition on colour that outlasts the interaction.
   ═══════════════════════════════════════════════════════════════════════════ */

export type SettingsFieldProps = {
  label?: string;
  value?: string;
  onChange?: (value: string) => void;
  /** Replaces the text box. Used for a state picker that must not be free text. */
  control?: React.ReactNode;
  placeholder?: string;
  type?: 'text' | 'email' | 'tel' | 'url' | 'number';
  /** Render a textarea with this many rows instead of an input. */
  rows?: number;
  /** Helper text under the control. */
  hint?: React.ReactNode;
  /** Validation message. Replaces `hint` and recolours the border. */
  error?: string | null;
  disabled?: boolean;
  readOnly?: boolean;
  /** Leading glyph inside the label, matching the row treatment. */
  icon?: React.ReactNode;
  id?: string;
  autoComplete?: string;
  /** Span every column of a parent grid. */
  fullWidth?: boolean;
};

export const SettingsField: React.FC<SettingsFieldProps> = ({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  rows,
  hint,
  error = null,
  disabled = false,
  readOnly = false,
  icon,
  id,
  autoComplete,
  fullWidth = false,
  control,
}) => {
  const reactId = useId();
  const fieldId = id ?? reactId;
  const hintId = `${fieldId}-hint`;
  const [focused, setFocused] = useState(false);

  const borderColor = error ? T.danger : focused ? T.gold : T.borderSubtle;

  const shared: React.CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    padding: rows ? '0.7rem 0.85rem' : '0.6rem 0.85rem',
    borderRadius: T.radiusField,
    border: `1px solid ${borderColor}`,
    // The ring, not the fill, carries focus. A field that brightens on focus
    // reads as a hole on warm paper.
    boxShadow: focused ? `0 0 0 3px ${T.ring}` : 'none',
    background: T.field,
    color: T.ink,
    fontFamily: T.font,
    ...TY.body,
    outline: 'none',
    resize: rows ? 'vertical' : undefined,
    opacity: disabled ? 0.55 : 1,
    cursor: disabled ? 'not-allowed' : readOnly ? 'default' : 'text',
  };

  const handle = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    onChange?.(e.target.value);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.35rem',
        minWidth: 0,
        gridColumn: fullWidth ? '1 / -1' : undefined,
      }}
    >
      {label && (
        <label
          htmlFor={fieldId}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            ...TY.caption,
            fontWeight: 600,
            color: T.muted,
            fontFamily: T.font,
          }}
        >
          {icon && (
            <span aria-hidden style={{ display: 'inline-flex' }}>
              {icon}
            </span>
          )}
          {label}
        </label>
      )}

      {control ? (
        control
      ) : rows ? (
        <textarea
          id={fieldId}
          value={value ?? ''}
          onChange={handle}
          placeholder={placeholder}
          rows={rows}
          disabled={disabled}
          readOnly={readOnly}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? hintId : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={shared}
        />
      ) : (
        <input
          id={fieldId}
          type={type}
          value={value ?? ''}
          onChange={handle}
          placeholder={placeholder}
          disabled={disabled}
          readOnly={readOnly}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? hintId : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={shared}
        />
      )}

      {(error || hint) && (
        <span
          id={hintId}
          role={error ? 'alert' : undefined}
          style={{ ...TY.caption, color: error ? T.danger : T.muted }}
        >
          {error || hint}
        </span>
      )}
    </div>
  );
};
