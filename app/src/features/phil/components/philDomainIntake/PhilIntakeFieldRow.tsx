import React from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import TimePicker from '@components/ui/TimePicker';
import type { PhilIntakeFormFieldV1 } from '../../types';
import type { PhilIntakeSelectOption } from './usePhilIntakePickerOptions';
import { PhilAddressAutocomplete } from './PhilAddressAutocomplete';
import { PhilIntakeChoiceCards } from './PhilIntakeChoiceCards';
import { PhilIntakeCurrencySlider } from './PhilIntakeCurrencySlider';

import styles from './PhilIntakeFieldRow.module.css';

export type PhilIntakeFieldRowProps = {
  field: PhilIntakeFormFieldV1;
  value: string;
  onChange: (id: string, v: string) => void;
  busy: boolean;
  /** Loaded options for this field's `optionsSource` (team, programs, grants). */
  loadedOptions: PhilIntakeSelectOption[];
  /** True while loading the field-specific source. */
  loadingOptions: boolean;
};

const PICKER_KINDS = new Set(['program_picker', 'grant_picker']);

export function PhilIntakeFieldRow({
  field: f,
  value: v,
  onChange,
  busy,
  loadedOptions,
  loadingOptions,
}: PhilIntakeFieldRowProps) {
  const kind = f.kind ?? 'text';

  if (kind === 'textarea') {
    return (
      <label key={f.id} className={styles.field}>
        <span className={styles.labelText}>{f.label}</span>
        <textarea
          value={v}
          onChange={(e) => onChange(f.id, e.target.value)}
          rows={f.rows ?? 3}
          placeholder={f.placeholder}
          disabled={busy}
          className={styles.control}
        />
      </label>
    );
  }

  if (kind === 'choice_cards') {
    return <PhilIntakeChoiceCards field={f} value={v} onChange={onChange} busy={busy} />;
  }

  if (kind === 'currency_slider') {
    return <PhilIntakeCurrencySlider field={f} value={v} onChange={onChange} busy={busy} />;
  }

  if (kind === 'select' || PICKER_KINDS.has(kind)) {
    const staticOpts = f.options ?? [];
    const merged: PhilIntakeSelectOption[] = [...staticOpts, ...loadedOptions];
    const placeholderLabel =
      kind === 'program_picker'
        ? 'Select a program (optional)'
        : kind === 'grant_picker'
          ? 'Select a grant (optional)'
          : null;

    return (
      <label key={f.id} className={styles.field}>
        <span className={styles.labelText}>{f.label}</span>
        <CustomSelect
          value={v}
          onChange={(e) => onChange(f.id, e.target.value)}
          disabled={busy || (loadingOptions && merged.length === 0)}
          className={styles.control}
        >
          {merged.length === 0 && loadingOptions ? (
            <option value="">Loading…</option>
          ) : (
            <>
              {placeholderLabel && !staticOpts.some((o) => o.value === '') ? (
                <option value="">{placeholderLabel}</option>
              ) : null}
              {merged.map((opt) => (
                <option key={`${f.id}:${opt.value || '__empty'}`} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </>
          )}
        </CustomSelect>
      </label>
    );
  }

  if (kind === 'currency') {
    return (
      <label key={f.id} className={styles.field}>
        <span className={styles.labelText}>{f.label}</span>
        <div className={styles.currencyWrapper}>
          <span className={styles.currencyPrefix}>$</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={v}
            onChange={(e) => onChange(f.id, e.target.value)}
            placeholder={f.placeholder ?? '0'}
            disabled={busy}
            className={`${styles.control} ${styles.currencyControl}`}
          />
        </div>
      </label>
    );
  }

  if (kind === 'address') {
    return (
      <label key={f.id} className={styles.field}>
        <span className={styles.labelText}>{f.label}</span>
        <PhilAddressAutocomplete
          id={f.id}
          value={v}
          placeholder={f.placeholder}
          disabled={busy}
          onChange={onChange}
        />
      </label>
    );
  }

  if (kind === 'date') {
    return (
      <label key={f.id} className={styles.field}>
        <span className={styles.labelText}>{f.label}</span>
        <DatePicker
          aria-label={f.label}
          value={v}
          disabled={busy}
          onChange={(next) => onChange(f.id, next)}
        />
      </label>
    );
  }

  if (kind === 'datetime-local') {
    const [datePart = '', timePart = ''] = v.split('T');
    const clock = timePart.slice(0, 5);
    const emit = (nextDate: string, nextTime: string) => {
      if (!nextDate && !nextTime) onChange(f.id, '');
      else if (!nextTime) onChange(f.id, nextDate);
      else if (!nextDate) onChange(f.id, nextTime);
      else onChange(f.id, `${nextDate}T${nextTime}`);
    };
    return (
      <div key={f.id} className={styles.field}>
        <span className={styles.labelText}>{f.label}</span>
        <DatePicker
          aria-label={`${f.label} date`}
          value={datePart}
          disabled={busy}
          onChange={(next) => emit(next, clock)}
        />
        <TimePicker
          aria-label={`${f.label} time`}
          value={clock}
          disabled={busy}
          onChange={(next) => emit(datePart, next)}
        />
      </div>
    );
  }

  const inputType = kind === 'email' ? 'email' : kind === 'number' ? 'number' : 'text';

  return (
    <label key={f.id} className={styles.field}>
      <span className={styles.labelText}>{f.label}</span>
      <input
        type={inputType}
        value={v}
        onChange={(e) => onChange(f.id, e.target.value)}
        placeholder={f.placeholder}
        disabled={busy}
        className={styles.control}
      />
    </label>
  );
}
