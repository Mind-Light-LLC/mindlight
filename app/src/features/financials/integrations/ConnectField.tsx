import React, { useState } from 'react';
import { Key, Eye, EyeOff } from 'lucide-react';

import './connectField.css';
import { FIELD_BORDER_FOCUS, LIGHT_CARD } from './connectFieldTheme';

/**
 * One credential field: a legible label, the input, and an optional hint.
 *
 * Shared by every pasted-key connect form so the composition bug described in
 * `connectFieldTheme.ts` cannot be reintroduced in one of them and not the
 * others. It was in two of them, in different ways, when this was written.
 *
 * A secret field gets a reveal toggle. Pasting a long opaque key into a masked
 * box with no way to check it is how a trailing space or a half-copied key turns
 * into "that key was not accepted", with nothing on screen to disconfirm it.
 */

export interface ConnectFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  /** Mask the value and offer a reveal toggle. */
  secret?: boolean;
  /** One line under the field, for what the value looks like or where it lives. */
  hint?: React.ReactNode;
}

export function ConnectField({
  id,
  label,
  value,
  onChange,
  placeholder,
  secret = false,
  hint,
}: ConnectFieldProps): JSX.Element {
  const [revealed, setRevealed] = useState(false);
  const [focused, setFocused] = useState(false);

  return (
    <div>
      <label
        htmlFor={id}
        style={{
          display: 'block',
          fontSize: '0.7rem',
          fontWeight: 800,
          color: LIGHT_CARD.labelInk,
          marginBottom: '0.45rem',
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
        }}
      >
        {label}
      </label>

      <div style={{ position: 'relative' }}>
        {secret && (
          <Key
            size={16}
            color={LIGHT_CARD.iconInk}
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: '0.9rem',
              top: '50%',
              transform: 'translateY(-50%)',
            }}
          />
        )}
        <input
          id={id}
          className={LIGHT_CARD.fieldClass}
          type={secret && !revealed ? 'password' : 'text'}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-describedby={hint ? `${id}-hint` : undefined}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: secret ? '0.8rem 2.6rem 0.8rem 2.5rem' : '0.8rem 1rem',
            background: LIGHT_CARD.fieldFill,
            color: LIGHT_CARD.ink,
            border: `1px solid ${focused ? FIELD_BORDER_FOCUS : LIGHT_CARD.fieldBorder}`,
            boxShadow: focused ? `0 0 0 3px ${FIELD_BORDER_FOCUS}22` : 'none',
            borderRadius: '12px',
            fontSize: '0.9rem',
            fontFamily: 'inherit',
            outline: 'none',
            transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
          }}
        />
        {secret && (
          <button
            type="button"
            onClick={() => setRevealed((prev) => !prev)}
            // Deliberately not `Show ${label}`. A secret field is the only field
            // that gets this toggle and there is at most one per provider, so the
            // referent is unambiguous, while interpolating the label would give
            // the button an accessible name containing the field's own name.
            // Anything looking the field up by label then matches two elements.
            aria-label={revealed ? 'Hide key' : 'Show key'}
            style={{
              position: 'absolute',
              right: '0.5rem',
              top: '50%',
              transform: 'translateY(-50%)',
              display: 'flex',
              alignItems: 'center',
              padding: '0.35rem',
              background: 'none',
              border: 'none',
              color: LIGHT_CARD.mutedInk,
              cursor: 'pointer',
            }}
          >
            {revealed ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        )}
      </div>

      {hint && (
        <p
          id={`${id}-hint`}
          style={{
            margin: '0.45rem 0 0',
            fontSize: '0.74rem',
            color: LIGHT_CARD.mutedInk,
            lineHeight: 1.5,
          }}
        >
          {hint}
        </p>
      )}
    </div>
  );
}

export default ConnectField;
