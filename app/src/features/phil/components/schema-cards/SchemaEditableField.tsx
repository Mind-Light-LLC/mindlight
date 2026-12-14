/**
 * Editable form field control for Phil composable schema cards.
 *
 * Uses declared `--ml-*` CSS custom properties, `@styles/accentGlass`,
 * `CustomSelect`, and `Checkbox`. Zero `.css` files, zero `any`, zero em dashes.
 */

import React from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import Checkbox from '@components/ui/Checkbox';
import { neutralGlass } from '@styles/accentGlass';
import { brand } from '@styles/palette';
import type { PhilCardField } from '@/types/philEnvelope';
import type { SchemaCardFieldValue } from './schemaCardTypes';

export interface SchemaEditableFieldProps {
  cardId: string;
  field: PhilCardField;
  value: SchemaCardFieldValue;
  disabled?: boolean;
  onChange: (key: string, next: SchemaCardFieldValue) => void;
}

export const schemaInputStyle: React.CSSProperties = {
  width: '100%',
  fontSize: '0.82rem',
  padding: '0.45rem 0.55rem',
  borderRadius: 8,
  border: '1px solid var(--ml-color-border-strong)',
  background: String(neutralGlass().background),
  color: 'var(--ml-color-text-primary)',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.74rem',
  fontWeight: 700,
  color: 'var(--ml-color-text-muted)',
  marginBottom: '0.25rem',
};

export function SchemaEditableField({
  cardId,
  field,
  value,
  disabled = false,
  onChange,
}: SchemaEditableFieldProps) {
  const id = `phil-schema-${cardId}-${field.key}`;
  const strVal = typeof value === 'boolean' ? '' : String(value);
  const testId = `schema-card-field-${field.key}`;

  let control: React.ReactNode;
  if (field.type === 'textarea') {
    control = (
      <textarea
        id={id}
        name={field.key}
        rows={3}
        value={strVal}
        disabled={disabled}
        onChange={(e) => onChange(field.key, e.target.value)}
        style={{ ...schemaInputStyle, resize: 'vertical' }}
        data-testid={testId}
      />
    );
  } else if (field.type === 'select') {
    control = (
      <CustomSelect
        id={id}
        name={field.key}
        value={strVal}
        disabled={disabled}
        onChange={(e) => onChange(field.key, e.target.value)}
        style={schemaInputStyle}
        data-testid={testId}
      >
        {(field.options ?? []).map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </CustomSelect>
    );
  } else if (field.type === 'checkbox') {
    control = (
      <Checkbox
        id={id}
        name={field.key}
        checked={value === true}
        disabled={disabled}
        color={brand.gold}
        onChange={(e) => onChange(field.key, e.target.checked)}
        data-testid={testId}
      />
    );
  } else {
    if (field.type === 'date') {
      control = (
        <DatePicker
          id={id}
          aria-label={field.label}
          value={strVal}
          disabled={disabled}
          onChange={(next) => onChange(field.key, next)}
        />
      );
    } else {
      const inputType = field.type === 'number' ? 'number' : 'text';
      control = (
        <input
          id={id}
          name={field.key}
          type={inputType}
          value={strVal}
          disabled={disabled}
          onChange={(e) => {
            if (field.type === 'number') {
              const parsed = e.target.value === '' ? '' : Number(e.target.value);
              onChange(field.key, Number.isNaN(parsed) ? '' : parsed);
            } else {
              onChange(field.key, e.target.value);
            }
          }}
          style={schemaInputStyle}
          data-testid={testId}
        />
      );
    }
  }

  return (
    <div style={{ marginBottom: '0.6rem' }}>
      <label htmlFor={id} style={labelStyle}>
        {field.label}
        {field.required ? <span style={{ color: 'var(--ml-color-danger-ink)' }}> *</span> : null}
      </label>
      {control}
    </div>
  );
}
