import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import Checkbox from '@components/ui/Checkbox';
import type { PhilCardField } from '@/types/philEnvelope';
import type { CardFieldValue, CardFieldValues } from './philCardEdits';

/**
 * The editable fields of a Phil form card. CONTROLLED: the parent holds the
 * values, so Approve sends what is on screen (see `philCardEdits.ts`). Before
 * this the inputs were uncontrolled and never read back, so an edit looked
 * accepted and then the staged value ran anyway.
 */
export interface PhilCardFieldsProps {
  fields: readonly PhilCardField[];
  values: CardFieldValues;
  errors: Readonly<Record<string, string>>;
  onChange: (key: string, value: CardFieldValue) => void;
}

const fieldLabelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.72rem',
  fontWeight: 700,
  color: 'var(--ml-color-text-muted, #44403c)',
  marginBottom: '0.25rem',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  fontSize: '0.82rem',
  padding: '0.45rem 0.55rem',
  borderRadius: 8,
  border: '1px solid var(--ml-color-border-strong, rgba(20, 18, 13, 0.14))',
  background: String(neutralGlass().background),
  color: 'var(--ml-color-text-primary, #1c1917)',
};

const invalidInputStyle: React.CSSProperties = {
  ...inputStyle,
  borderColor: 'var(--ml-color-danger-ink, #b45309)',
};

const errorStyle: React.CSSProperties = {
  margin: '0.25rem 0 0',
  fontSize: '0.72rem',
  fontWeight: 600,
  color: 'var(--ml-color-danger-ink, #b45309)',
};

function CardField(props: {
  field: PhilCardField;
  value: CardFieldValue;
  error: string | undefined;
  onChange: (key: string, value: CardFieldValue) => void;
}) {
  const { field, value, error, onChange } = props;
  const id = `phil-field-${field.key}`;
  const errorId = `${id}-error`;
  const text = typeof value === 'string' ? value : '';
  const set = (next: CardFieldValue) => onChange(field.key, next);
  const common = {
    id,
    name: field.key,
    value: text,
    style: error ? invalidInputStyle : inputStyle,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? errorId : undefined,
    'data-testid': id,
  };

  let control: React.ReactNode;
  if (field.type === 'textarea') {
    control = (
      <textarea
        {...common}
        rows={3}
        style={{ ...common.style, resize: 'vertical' }}
        onChange={(e) => set(e.target.value)}
      />
    );
  } else if (field.type === 'select') {
    control = (
      <CustomSelect
        id={id}
        name={field.key}
        value={text}
        onChange={(e) => set(e.target.value)}
        style={inputStyle}
        data-testid={id}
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
        onChange={(e) => set(e.target.checked)}
        data-testid={id}
      />
    );
  } else {
    if (field.type === 'date') {
      control = (
        <DatePicker id={id} aria-label={field.label} value={text} onChange={(next) => set(next)} />
      );
    } else {
      const inputType = field.type === 'number' ? 'number' : 'text';
      control = <input {...common} type={inputType} onChange={(e) => set(e.target.value)} />;
    }
  }

  return (
    <div style={{ marginBottom: '0.6rem' }}>
      <label htmlFor={id} style={fieldLabelStyle}>
        {field.label}
        {field.required ? (
          <span style={{ color: 'var(--ml-color-danger-ink, #b45309)' }}> *</span>
        ) : null}
      </label>
      {control}
      {error ? (
        <p id={errorId} role="alert" style={errorStyle}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function PhilCardFields({ fields, values, errors, onChange }: PhilCardFieldsProps) {
  return (
    <div style={{ padding: '0 1rem 0.6rem' }} data-testid="phil-card-fields">
      {fields.map((field) => (
        <CardField
          key={field.key}
          field={field}
          value={values[field.key] ?? ''}
          error={errors[field.key]}
          onChange={onChange}
        />
      ))}
    </div>
  );
}
