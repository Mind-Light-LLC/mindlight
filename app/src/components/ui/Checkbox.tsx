import React from 'react';

/**
 * Change payload handed to `onChange`. Modeled after a native checkbox
 * change event so the common `(e) => e.target.checked` consumer pattern
 * keeps working.
 */
export interface CheckboxChangeEvent {
  target: { checked: boolean; value: string; name?: string };
}

export interface CheckboxProps {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (event: CheckboxChangeEvent) => void;
  disabled?: boolean;
  size?: number;
  /** Accent color for the checked state (border + fill). Defaults to brand gold. */
  color?: string;
  /** Applied to the outer wrapper — use for layout tweaks like `marginTop` in a flex row. */
  style?: React.CSSProperties;
  className?: string;
  id?: string;
  name?: string;
  'aria-label'?: string;
  'data-testid'?: string;
}

/**
 * Custom checkbox: a real (visually-hidden but focusable) native `<input
 * type="checkbox">` for state/keyboard/form semantics, painted over with a
 * branded square + checkmark. Use this instead of a bare native checkbox
 * anywhere the app needs an on/off selection control.
 *
 * ```tsx
 * <Checkbox checked={selected} onChange={(e) => setSelected(e.target.checked)} />
 * ```
 */
const Checkbox = ({
  checked,
  defaultChecked,
  onChange,
  disabled = false,
  size = 16,
  color = '#D4AF37',
  style = {},
  className = '',
  id,
  name,
  'aria-label': ariaLabel,
  'data-testid': dataTestId,
}: CheckboxProps) => {
  const isControlled = checked !== undefined;
  const [uncontrolledChecked, setUncontrolledChecked] = React.useState(Boolean(defaultChecked));
  const isChecked = isControlled ? Boolean(checked) : uncontrolledChecked;

  return (
    <span
      className={className}
      style={{
        position: 'relative',
        display: 'inline-flex',
        flexShrink: 0,
        width: size,
        height: size,
        ...style,
      }}
    >
      <input
        type="checkbox"
        id={id}
        name={name}
        checked={isChecked}
        disabled={disabled}
        aria-label={ariaLabel}
        data-testid={dataTestId}
        onChange={(event) => {
          if (!isControlled) setUncontrolledChecked(event.target.checked);
          onChange?.({
            target: {
              checked: event.target.checked,
              value: event.target.checked ? 'on' : '',
              name,
            },
          });
        }}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          margin: 0,
          opacity: 0,
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
      />
      <span
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          borderRadius: '4px',
          border: isChecked ? `2px solid ${color}` : '2px solid #ccc',
          background: isChecked ? color : '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: 'all 0.15s ease',
          flexShrink: 0,
          opacity: disabled ? 0.6 : 1,
          pointerEvents: 'none',
        }}
      >
        {isChecked && (
          <svg width={size * 0.6} height={size * 0.5} viewBox="0 0 10 8" fill="none">
            <path
              d="M1 4L3.5 6.5L9 1"
              stroke="#fff"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
    </span>
  );
};

export default Checkbox;
