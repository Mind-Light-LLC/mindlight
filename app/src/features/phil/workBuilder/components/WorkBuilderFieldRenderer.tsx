import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import type { PhilWorkBuilderField } from '../types';

type WorkBuilderFieldRendererProps = {
  field: PhilWorkBuilderField;
  value: string;
  onChange: (fieldId: string, value: string) => void;
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  border: '1px solid rgba(15,23,42,0.12)',
  borderRadius: 10,
  padding: '0.65rem 0.75rem',
  fontSize: '0.82rem',
  fontFamily: '"Manrope", sans-serif',
  boxSizing: 'border-box',
  background: String(neutralGlass().background),
};

export function WorkBuilderFieldRenderer({
  field,
  value,
  onChange,
}: WorkBuilderFieldRendererProps) {
  const label = (
    <label style={{ display: 'grid', gap: '0.32rem' }}>
      <span
        style={{
          fontSize: '0.74rem',
          fontWeight: 800,
          color: 'var(--ml-color-text-muted, #334155)',
        }}
      >
        {field.label}
        {field.required ? (
          <span style={{ color: 'var(--ml-color-danger-ink, #b45309)' }}> *</span>
        ) : null}
      </span>
      {field.helpText ? (
        <span
          style={{
            fontSize: '0.7rem',
            lineHeight: 1.45,
            color: 'var(--ml-color-text-muted, #64748b)',
          }}
        >
          {field.helpText}
        </span>
      ) : null}
    </label>
  );

  const common = {
    value,
    placeholder: field.placeholder,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
    ) => onChange(field.id, event.target.value),
  };

  if (field.kind === 'textarea' || field.kind === 'document_source') {
    return (
      <div style={{ display: 'grid', gap: '0.4rem' }}>
        {label}
        <textarea
          {...common}
          rows={field.rows ?? 3}
          style={{ ...inputStyle, resize: 'vertical' }}
        />
      </div>
    );
  }

  if (field.kind === 'select') {
    return (
      <div style={{ display: 'grid', gap: '0.4rem' }}>
        {label}
        <CustomSelect
          value={common.value}
          placeholder={common.placeholder}
          onChange={(event) => onChange(field.id, event.target.value)}
          style={inputStyle}
        >
          <option value="">Choose one</option>
          {field.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </CustomSelect>
      </div>
    );
  }

  if (field.kind === 'date') {
    return (
      <div style={{ display: 'grid', gap: '0.4rem' }}>
        {label}
        <DatePicker
          aria-label={field.label}
          value={value}
          onChange={(next) => onChange(field.id, next)}
        />
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '0.4rem' }}>
      {label}
      <input
        {...common}
        type={field.kind === 'number' ? 'number' : 'text'}
        inputMode={field.kind === 'currency' ? 'decimal' : undefined}
        style={inputStyle}
      />
    </div>
  );
}
