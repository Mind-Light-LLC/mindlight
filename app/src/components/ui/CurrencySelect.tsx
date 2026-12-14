import { useMemo, type CSSProperties } from 'react';
import CustomSelect from './CustomSelect';
import { isoCurrencyOptions } from '@lib/isoCurrency';

export interface CurrencySelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  'aria-label'?: string;
  placeholder?: string;
  style?: CSSProperties;
}

/** ISO 4217 currency. The stored value stays a three-letter code. */
export function CurrencySelect({
  id,
  value,
  onChange,
  disabled,
  'aria-label': ariaLabel = 'Currency',
  placeholder = 'Choose a currency',
  style,
}: CurrencySelectProps) {
  const options = useMemo(() => isoCurrencyOptions(value), [value]);
  return (
    <CustomSelect
      id={id}
      aria-label={ariaLabel}
      value={value.trim().toUpperCase()}
      disabled={disabled}
      placeholder={placeholder}
      style={{ width: '100%', ...style }}
      menuStyle={{ maxHeight: '280px' }}
      options={options}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
