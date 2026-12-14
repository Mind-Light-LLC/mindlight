import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { colors, radius } from '@styles/tokens';

/**
 * One labelled, icon-led text field of the team invite form. Split out of
 * `TeamInviteModal` on 2026-09-02 (D1.1c) so the modal stays under the
 * modularity cap once it composes the Modal contract; the look is unchanged.
 */
interface InviteTextFieldProps {
  label: string;
  icon: LucideIcon;
  type?: 'email' | 'text';
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  inputRef?: React.RefObject<HTMLInputElement>;
}

export default function InviteTextField({
  label,
  icon: Icon,
  type = 'text',
  placeholder,
  value,
  onChange,
  required = false,
  inputRef,
}: InviteTextFieldProps) {
  return (
    <div>
      <label
        style={{
          display: 'block',
          fontSize: '0.75rem',
          fontWeight: 700,
          color: colors.textTertiary,
          marginBottom: '0.5rem',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
        }}
      >
        {label}
      </label>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          padding: '0.75rem 1rem',
          border: `2px solid ${colors.overlay6}`,
          borderRadius: radius.lg,
          background: colors.overlay3,
          transition: 'border-color 0.2s',
        }}
      >
        <Icon size={16} color={colors.textMuted} />
        <input
          ref={inputRef}
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          aria-label={label}
          style={{
            flex: 1,
            border: 'none',
            background: 'transparent',
            outline: 'none',
            fontSize: '0.9rem',
            color: colors.textPrimary,
          }}
        />
      </div>
    </div>
  );
}
