import React, { forwardRef, useId, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { refuseNativeDateTimeType, type TextEntryType } from './refuseNativeDateTime';

/**
 * ═══════════════════════════════════════════════════════════════════════
 *  CUSTOM TEXT INPUT — Branded text field with label/error/icon support
 * ═══════════════════════════════════════════════════════════════════════
 *
 * A styled drop-in replacement for a raw `<input>` so text entry matches the
 * rest of the app's custom UI (CustomSelect, DatePicker, Checkbox) instead of
 * an unstyled browser default. Forwards all standard `<input>` props/events
 * (value, onChange, placeholder, required, disabled, name, id, ...) so it can
 * usually replace a native `<input>` without changing the surrounding logic.
 *
 * ```tsx
 * <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
 * ```
 */
export interface InputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'style' | 'type'
> {
  type?: TextEntryType;
  label?: React.ReactNode;
  error?: string;
  helperText?: React.ReactNode;
  /** Optional leading icon, rendered inside the field on the left. */
  icon?: LucideIcon;
  /** Applied to the outer wrapper (label + field + helper text). */
  containerStyle?: React.CSSProperties;
  /** Applied to the field's outer border/background box. */
  style?: React.CSSProperties;
  /** Applied to the native `<input>` element itself. */
  inputStyle?: React.CSSProperties;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      helperText,
      icon: Icon,
      containerStyle = {},
      style = {},
      inputStyle = {},
      disabled,
      required,
      id,
      className = '',
      onFocus,
      onBlur,
      type = 'text',
      ...inputProps
    },
    ref,
  ) => {
    refuseNativeDateTimeType(type);
    const [isFocused, setIsFocused] = useState(false);
    const generatedId = useId();
    const fieldId = id ?? generatedId;

    const borderColor = error
      ? 'var(--ml-color-danger, #dc2626)'
      : isFocused
        ? 'var(--ml-color-accent-gold, #D4AF37)'
        : 'var(--ml-color-border-strong, #e5e7eb)';

    return (
      <div className={className} style={{ width: '100%', ...containerStyle }}>
        {label && (
          <label
            htmlFor={fieldId}
            style={{
              display: 'block',
              fontSize: '0.875rem',
              fontWeight: 600,
              color: 'var(--ml-color-text-primary, #374151)',
              marginBottom: '0.4rem',
            }}
          >
            {label}{' '}
            {required && <span style={{ color: 'var(--ml-color-danger, #dc2626)' }}>*</span>}
          </label>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            width: '100%',
            padding: '0.6rem 1rem',
            background: disabled
              ? 'var(--ml-color-surface-muted, #f9fafb)'
              : 'var(--ml-color-surface-card, #fff)',
            border: `1px solid ${borderColor}`,
            borderRadius: '10px',
            boxShadow: isFocused ? '0 0 0 3px rgba(212, 175, 55, 0.12)' : 'none',
            transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
            opacity: disabled ? 0.6 : 1,
            boxSizing: 'border-box',
            ...style,
          }}
        >
          {Icon && (
            <Icon size={16} color="var(--ml-color-text-muted, #9ca3af)" style={{ flexShrink: 0 }} />
          )}
          <input
            ref={ref}
            id={fieldId}
            disabled={disabled}
            required={required}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error || helperText ? `${fieldId}-note` : undefined}
            onFocus={(e) => {
              setIsFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setIsFocused(false);
              onBlur?.(e);
            }}
            style={{
              flex: 1,
              width: '100%',
              minWidth: 0,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              fontSize: '0.875rem',
              fontFamily: 'inherit',
              color: 'var(--ml-color-text-primary, #111827)',
              ...inputStyle,
            }}
            {...inputProps}
            type={type}
          />
        </div>

        {(error || helperText) && (
          <p
            id={`${fieldId}-note`}
            style={{
              margin: '0.35rem 0 0',
              fontSize: '0.75rem',
              color: error
                ? 'var(--ml-color-danger, #dc2626)'
                : 'var(--ml-color-text-muted, #6b7280)',
            }}
          >
            {error || helperText}
          </p>
        )}
      </div>
    );
  },
);

Input.displayName = 'Input';

export default Input;
