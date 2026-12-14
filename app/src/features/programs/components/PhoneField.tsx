import { formatUsPhone, isValidUsPhone } from '@lib/usPhone';

export interface PhoneFieldProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  'aria-label'?: string;
  placeholder?: string;
  style?: React.CSSProperties;
}

/**
 * US phone entry. Digits are formatted as they are typed. An empty value is
 * allowed; a partial number is marked invalid so it cannot be stored quietly.
 */
export function PhoneField({
  id,
  value,
  onChange,
  disabled,
  'aria-label': ariaLabel = 'Phone',
  placeholder = '(555) 555-0100',
  style,
}: PhoneFieldProps) {
  const invalid = value.trim() !== '' && !isValidUsPhone(value);
  return (
    <input
      id={id}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      aria-label={ariaLabel}
      aria-invalid={invalid || undefined}
      placeholder={placeholder}
      disabled={disabled}
      value={value}
      onChange={(event) => onChange(formatUsPhone(event.target.value))}
      style={style}
    />
  );
}

export { isValidUsPhone };
