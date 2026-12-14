import React from 'react';
import Checkbox from '@components/ui/Checkbox';
import CustomSelect from '@components/ui/CustomSelect';
import { refuseNativeDateTimeType, type TextEntryType } from '@components/ui/refuseNativeDateTime';

import { FINANCIAL_TAB_ACCENT } from '../../../theme/financialGlassTheme';

/**
 * Form primitives for the record-a-gift sheet.
 *
 * Split out so the sheet itself stays about the gift rather than about input
 * styling, and so every field gets the same three things without a caller
 * remembering to add them: a real `<label>` bound by id, an error rendered
 * where the field is, and `aria-invalid` when it is wrong.
 */

const CONTROL: React.CSSProperties = {
  width: '100%',
  padding: '0.5rem 0.65rem',
  borderRadius: 10,
  border: '1px solid var(--ml-color-border-subtle, rgba(26,26,23,0.16))',
  background: 'var(--ml-color-surface-elevated, #fffdf7)',
  color: 'var(--ml-color-text-primary, #1a1a17)',
  fontSize: '0.85rem',
  fontFamily: 'inherit',
};

export interface FieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}

export const Field = ({ id, label, error, hint, children }: FieldProps) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
    <label htmlFor={id} className="text-sm text-primary" style={{ fontWeight: 700 }}>
      {label}
    </label>
    {children}
    {hint && !error && (
      <span className="text-secondary" style={{ fontSize: '0.72rem', lineHeight: 1.4 }}>
        {hint}
      </span>
    )}
    {error && (
      <span
        role="alert"
        style={{ fontSize: '0.72rem', lineHeight: 1.4, color: 'var(--ml-color-danger, #b3261e)' }}
      >
        {error}
      </span>
    )}
  </div>
);

export interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  type?: Extract<TextEntryType, 'text' | 'email'>;
  placeholder?: string;
  inputMode?: 'text' | 'decimal';
}

export const TextField = ({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  type = 'text',
  placeholder,
  inputMode,
}: TextFieldProps) => {
  refuseNativeDateTimeType(type);
  return (
    <Field id={id} label={label} error={error} hint={hint}>
      <input
        id={id}
        type={type}
        value={value}
        inputMode={inputMode}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        onChange={(event) => onChange(event.target.value)}
        style={CONTROL}
      />
    </Field>
  );
};

export interface SelectFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
  error?: string;
  hint?: string;
  placeholder?: string;
}

export const SelectField = ({
  id,
  label,
  value,
  onChange,
  options,
  error,
  hint,
  placeholder = 'Choose one',
}: SelectFieldProps) => (
  <Field id={id} label={label} error={error} hint={hint}>
    {/* CustomSelect, not a native <select>: the workspace bans the native menu
        because it renders in the OS chrome and ignores the scene entirely. */}
    <CustomSelect
      id={id}
      aria-label={label}
      value={value}
      placeholder={placeholder}
      options={options as Array<{ value: string; label: string }>}
      onChange={(event) => onChange(event.target.value)}
      style={error ? { ...CONTROL, border: '1px solid var(--ml-color-danger, #b3261e)' } : CONTROL}
    />
  </Field>
);

export interface TextAreaFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
}

export const TextAreaField = ({ id, label, value, onChange, hint }: TextAreaFieldProps) => (
  <Field id={id} label={label} hint={hint}>
    <textarea
      id={id}
      value={value}
      rows={2}
      onChange={(event) => onChange(event.target.value)}
      style={{ ...CONTROL, resize: 'vertical' }}
    />
  </Field>
);

export interface CheckboxFieldProps {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export const CheckboxField = ({ id, label, checked, onChange }: CheckboxFieldProps) => (
  <label
    htmlFor={id}
    className="text-sm text-secondary"
    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}
  >
    <Checkbox
      id={id}
      aria-label={label}
      checked={checked}
      color={FINANCIAL_TAB_ACCENT}
      onChange={(event) => onChange(event.target.checked)}
    />
    {label}
  </label>
);
