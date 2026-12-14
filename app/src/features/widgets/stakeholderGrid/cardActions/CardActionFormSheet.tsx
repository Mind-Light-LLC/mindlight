import React from 'react';
import type { CardActionFieldSpec, CardActionSpec } from './cardActionTypes';
import styles from '../stakeholderGrid.module.css';

export interface CardActionFormSheetProps {
  readonly action: CardActionSpec;
  readonly fields: readonly CardActionFieldSpec[];
  readonly values: Readonly<Record<string, string>>;
  readonly onChangeField: (key: string, value: string) => void;
  readonly onSubmit: (event: React.FormEvent) => void;
  readonly onCancel: () => void;
}

export function CardActionFormSheet({
  action,
  fields,
  values,
  onChangeField,
  onSubmit,
  onCancel,
}: CardActionFormSheetProps): React.ReactElement {
  return (
    <form
      onSubmit={onSubmit}
      data-testid={`card-action-form-${action.id}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.65rem',
        padding: '0.85rem 1rem',
        marginBottom: '0.75rem',
        borderRadius: '14px',
        border: '1px solid var(--ml-color-border-subtle)',
        background: 'var(--ml-color-bg-elevated)',
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '0.65rem',
        }}
      >
        {fields.map((field) => {
          const inputId = `card-action-input-${action.id}-${field.key}`;
          const val = values[field.key] ?? field.defaultValue;
          if (field.kind === 'select' && field.options) {
            return (
              <div
                key={field.key}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.28rem',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: 'var(--ml-color-text-primary)',
                }}
              >
                <span>{field.label}</span>
                <div
                  role="radiogroup"
                  aria-label={field.label}
                  style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}
                >
                  {field.options.map((opt) => {
                    const selected = val === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => onChangeField(field.key, opt.value)}
                        style={{
                          padding: '0.34rem 0.65rem',
                          borderRadius: '999px',
                          border: '1px solid var(--ml-color-border-subtle)',
                          background: selected
                            ? 'var(--ml-color-text-primary)'
                            : 'var(--ml-color-bg-elevated)',
                          color: selected
                            ? 'var(--ml-color-bg-elevated)'
                            : 'var(--ml-color-text-primary)',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }

          return (
            <label
              key={field.key}
              htmlFor={inputId}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.25rem',
                fontSize: '0.75rem',
                fontWeight: 600,
                color: 'var(--ml-color-text-primary)',
              }}
            >
              <span>{field.label}</span>
              <input
                id={inputId}
                type={field.kind === 'number' ? 'number' : 'text'}
                value={val}
                placeholder={field.placeholder}
                required={field.required !== false}
                onChange={(e) => onChangeField(field.key, e.target.value)}
                style={{
                  padding: '0.42rem 0.6rem',
                  borderRadius: '10px',
                  border: '1px solid var(--ml-color-border-subtle)',
                  background: 'var(--ml-color-bg-elevated)',
                  color: 'var(--ml-color-text-primary)',
                  fontSize: '0.82rem',
                }}
              />
            </label>
          );
        })}
      </div>

      <div
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.5rem' }}
      >
        <button
          type="button"
          className={styles.secondaryActionBtn}
          data-testid="card-action-form-cancel"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="submit"
          className={styles.primaryActionBtn}
          data-testid="card-action-form-continue"
        >
          Review &amp; Verify
        </button>
      </div>
    </form>
  );
}
