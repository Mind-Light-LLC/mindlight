/**
 * FormDescriptorFields - draws a `FormDescriptorV1` with WCAG 2.2 AA / iOS
 * VoiceOver semantics (`<fieldset><legend>` for choice groups, 44x44pt minimum
 * touch targets, `aria-invalid`, `aria-describedby`, `role="alert"`, smart
 * `autoComplete`/`inputMode`), mobile `photo` camera capture, and progressive
 * multilingual voice dictation.
 */
import React from 'react';
import DatePicker from '@components/ui/DatePicker';
import type { FormDescriptorV1, FormFieldV1 } from '@/lib/formDescriptorV1';
import {
  getFormUiStrings,
  inferFieldAutoComplete,
  type SupportedFormLocale,
} from './formAccessibilityAndLocale';
import { VoiceFieldDictationButton } from './FormVoiceAndInviteBar';

const INK = 'var(--ml-color-text-primary, #111827)';
const INK_MUTED = 'var(--ml-color-text-muted, #64748b)';
const BORDER = 'var(--ml-color-border-subtle, rgba(15,23,42,0.12))';

export type FormAnswers = Record<string, string | string[]>;

export interface FormDescriptorFieldsProps {
  descriptor: FormDescriptorV1;
  answers: FormAnswers;
  onChange: (key: string, value: string | string[]) => void;
  missingKeys?: string[];
  disabled?: boolean;
  accent: string;
  locale?: SupportedFormLocale;
}

const controlStyle = (invalid: boolean): React.CSSProperties => ({
  width: '100%',
  minHeight: '44px',
  padding: '0.55rem 0.7rem',
  borderRadius: 10,
  border: `1px solid ${invalid ? 'var(--ml-color-danger, #dc2626)' : BORDER}`,
  background: 'var(--ml-glass-surface-bg, rgba(255,255,255,0.66))',
  color: INK,
  fontSize: '0.95rem',
  fontFamily: 'inherit',
  boxSizing: 'border-box',
});

const choiceButtonStyle = (
  on: boolean,
  accent: string,
  disabled?: boolean,
): React.CSSProperties => ({
  minHeight: '44px',
  minWidth: '44px',
  padding: '0.45rem 0.9rem',
  borderRadius: 999,
  cursor: disabled ? 'not-allowed' : 'pointer',
  fontSize: '0.86rem',
  fontWeight: 700,
  fontFamily: 'inherit',
  border: `1px solid ${on ? accent : BORDER}`,
  background: on ? accent : 'transparent',
  color: on ? '#fff' : INK,
});

function Field({
  field,
  answers,
  onChange,
  invalid,
  disabled,
  accent,
  locale,
}: {
  field: FormFieldV1;
  answers: FormAnswers;
  onChange: (key: string, value: string | string[]) => void;
  invalid: boolean;
  disabled?: boolean;
  accent: string;
  locale: SupportedFormLocale;
}) {
  const ui = getFormUiStrings(locale);
  const value = answers[field.key];
  const single = typeof value === 'string' ? value : '';
  const many = Array.isArray(value) ? value : [];
  const id = `form-field-${field.key}`;
  const helpId = field.help ? `form-help-${field.key}` : undefined;
  const errId = invalid ? `form-err-${field.key}` : undefined;
  const describedBy = [helpId, errId].filter(Boolean).join(' ') || undefined;

  const isChoiceGroup =
    field.type === 'single_select' || field.type === 'multi_select' || field.type === 'yes_no';

  if (isChoiceGroup) {
    const multi = field.type === 'multi_select';
    const options =
      field.type === 'yes_no'
        ? [
            { value: 'Yes', label: ui.yesLabel },
            { value: 'No', label: ui.noLabel },
          ]
        : (field.options ?? []);

    return (
      <fieldset
        aria-describedby={describedBy}
        style={{
          border: 'none',
          margin: 0,
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem',
        }}
      >
        <legend style={{ fontSize: '0.84rem', fontWeight: 700, color: INK, padding: 0 }}>
          {field.label}
          {field.required ? <span style={{ color: accent, marginLeft: 4 }}>*</span> : null}
        </legend>
        {field.help ? (
          <span id={helpId} style={{ fontSize: '0.76rem', color: INK_MUTED }}>
            {field.help}
          </span>
        ) : null}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginTop: '0.2rem' }}>
          {options.map((opt) => {
            const on = multi ? many.includes(opt.value) : single === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={on}
                disabled={disabled}
                onClick={() =>
                  onChange(
                    field.key,
                    multi
                      ? on
                        ? many.filter((v) => v !== opt.value)
                        : [...many, opt.value]
                      : opt.value,
                  )
                }
                style={choiceButtonStyle(on, accent, disabled)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {invalid ? (
          <span
            id={errId}
            role="alert"
            style={{ fontSize: '0.74rem', color: 'var(--ml-color-danger, #dc2626)' }}
          >
            {ui.requiredFieldAlert}
          </span>
        ) : null}
      </fieldset>
    );
  }

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      onChange(field.key, '');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange(field.key, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const renderControl = () => {
    if (field.type === 'long_text') {
      return (
        <textarea
          id={id}
          rows={3}
          value={single}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(field.key, e.target.value)}
          style={{ ...controlStyle(invalid), minHeight: '88px', resize: 'vertical' }}
        />
      );
    }
    if (field.type === 'photo') {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <input
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            capture="environment"
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={handlePhotoSelect}
            style={controlStyle(invalid)}
          />
          {single ? (
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: accent }}>
              {ui.photoAttachedLabel}
            </span>
          ) : null}
        </div>
      );
    }
    if (field.type === 'date') {
      return (
        <DatePicker
          id={id}
          aria-label={field.label}
          value={single}
          disabled={disabled}
          onChange={(next) => onChange(field.key, next)}
        />
      );
    }
    const inputType =
      field.type === 'email'
        ? 'email'
        : field.type === 'phone'
          ? 'tel'
          : field.type === 'number'
            ? 'number'
            : 'text';
    const hints = inferFieldAutoComplete(field.type, field.key, field.label);
    return (
      <input
        id={id}
        type={inputType}
        value={single}
        disabled={disabled}
        autoComplete={hints.autoComplete}
        inputMode={hints.inputMode}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(field.key, e.target.value)}
        style={controlStyle(invalid)}
      />
    );
  };

  const supportsVoice = field.type === 'short_text' || field.type === 'long_text';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.5rem',
        }}
      >
        <label htmlFor={id} style={{ fontSize: '0.84rem', fontWeight: 700, color: INK }}>
          {field.label}
          {field.required ? <span style={{ color: accent, marginLeft: 4 }}>*</span> : null}
        </label>
        {supportsVoice ? (
          <VoiceFieldDictationButton
            locale={locale}
            fieldLabel={field.label}
            disabled={disabled}
            onTranscript={(spoken) => onChange(field.key, single ? `${single} ${spoken}` : spoken)}
          />
        ) : null}
      </div>
      {field.help ? (
        <span id={helpId} style={{ fontSize: '0.76rem', color: INK_MUTED }}>
          {field.help}
        </span>
      ) : null}
      {renderControl()}
      {invalid ? (
        <span
          id={errId}
          role="alert"
          style={{ fontSize: '0.74rem', color: 'var(--ml-color-danger, #dc2626)' }}
        >
          {ui.requiredFieldAlert}
        </span>
      ) : null}
    </div>
  );
}

export function FormDescriptorFields({
  descriptor,
  answers,
  onChange,
  missingKeys = [],
  disabled,
  accent,
  locale = 'en',
}: FormDescriptorFieldsProps) {
  const missing = new Set(missingKeys);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem' }}>
      {descriptor.fields.map((field) => (
        <Field
          key={field.key}
          field={field}
          answers={answers}
          onChange={onChange}
          invalid={missing.has(field.key)}
          disabled={disabled}
          accent={accent}
          locale={locale}
        />
      ))}
    </div>
  );
}

export function findMissingRequired(descriptor: FormDescriptorV1, answers: FormAnswers): string[] {
  return descriptor.fields
    .filter((field) => {
      if (!field.required) return false;
      const value = answers[field.key];
      if (Array.isArray(value)) return value.length === 0;
      return typeof value !== 'string' || value.trim() === '';
    })
    .map((field) => field.key);
}
