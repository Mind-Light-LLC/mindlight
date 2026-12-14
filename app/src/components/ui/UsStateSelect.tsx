import { useMemo, type CSSProperties } from 'react';
import CustomSelect from './CustomSelect';
import { stateCodeFor, usStateOptions } from '@lib/usStates';

export interface UsStateSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  'aria-label'?: string;
  placeholder?: string;
  style?: CSSProperties;
}

/** US state or territory. The stored value is the USPS abbreviation. */
export function UsStateSelect({
  id,
  value,
  onChange,
  disabled,
  'aria-label': ariaLabel = 'State',
  placeholder = 'Choose a state',
  style,
}: UsStateSelectProps) {
  const options = useMemo(() => usStateOptions(value), [value]);
  const selected = stateCodeFor(value) ?? value;
  return (
    <CustomSelect
      id={id}
      aria-label={ariaLabel}
      value={selected}
      disabled={disabled}
      placeholder={placeholder}
      style={{ width: '100%', ...style }}
      menuStyle={{ maxHeight: '280px' }}
      options={options}
      onChange={(event) => onChange(stateCodeFor(event.target.value) ?? event.target.value)}
    />
  );
}
