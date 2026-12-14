/**
 * The composer's whole visual vocabulary: a section, a chip, and one plain
 * input. Everything the create-event screen shows is built from these three.
 *
 * Keeping it this small is the point. The old creator carried its own
 * `inputStyle`, `labelStyle`, and `sectionStyle` literals pinned to `${T.bgSurface}`
 * and `#1a1a1a`, so it could not follow the scene any more than the workspace
 * behind it could. These read the theme contract instead.
 */
import React from 'react';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { refuseNativeDateTimeType, type TextEntryType } from '@components/ui/refuseNativeDateTime';

import { EVENT_WORKSPACE_TOKENS as T } from '../../theme/workspaceTokens';

/** A labelled block. `hint` answers "why am I being asked this" in a few words. */
export function Section({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', flexWrap: 'wrap' }}>
        <h3
          style={{
            margin: 0,
            fontSize: '0.72rem',
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: T.muted,
          }}
        >
          {label}
        </h3>
        {hint ? <span style={{ fontSize: '0.78rem', color: T.faint }}>{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}

/** A horizontal wrap of chips. */
export function ChipRow({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>{children}</div>;
}

export interface ChipProps {
  label: string;
  selected: boolean;
  onSelect: () => void;
  icon?: LucideIcon;
  /** Secondary line inside the chip, for a hint like "RSVP only". */
  hint?: string;
}

/**
 * A single choice. Renders as a real `button` with `aria-pressed`, so the whole
 * composer is operable from the keyboard and reads correctly to a screen reader,
 * which the old div-with-onClick chips did not.
 */
export function Chip({ label, selected, onSelect, icon: Icon, hint }: ChipProps) {
  return (
    <motion.button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.45rem',
        padding: hint ? '0.55rem 0.85rem' : '0.5rem 0.85rem',
        borderRadius: '999px',
        cursor: 'pointer',
        fontSize: '0.88rem',
        fontWeight: selected ? 700 : 500,
        lineHeight: 1.25,
        textAlign: 'left',
        color: selected ? T.accent : T.ink,
        background: selected ? T.accentSoft : 'transparent',
        border: `1px solid ${selected ? T.accent : T.borderSubtle}`,
        transition: 'background 0.15s, border-color 0.15s, color 0.15s',
      }}
    >
      {Icon ? <Icon size={15} aria-hidden /> : null}
      <span style={{ display: 'flex', flexDirection: 'column' }}>
        <span>{label}</span>
        {hint ? (
          <span style={{ fontSize: '0.7rem', fontWeight: 500, color: T.muted }}>{hint}</span>
        ) : null}
      </span>
    </motion.button>
  );
}

/** The composer's only text input style. */
export const inputStyle: React.CSSProperties = {
  width: '100%',
  background: T.bgSurface,
  border: `1px solid ${T.borderSubtle}`,
  borderRadius: '12px',
  padding: '0.7rem 0.85rem',
  color: T.ink,
  fontSize: '0.92rem',
  fontFamily: 'inherit',
  outline: 'none',
  boxSizing: 'border-box',
};

/** A labelled plain input, used only where the answer is genuinely free text. */
export function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  multiline = false,
  autoFocus = false,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: TextEntryType;
  multiline?: boolean;
  autoFocus?: boolean;
}) {
  refuseNativeDateTimeType(type);
  const shared = {
    style: multiline
      ? { ...inputStyle, minHeight: '84px', resize: 'vertical' as const }
      : inputStyle,
    value: value ?? '',
    placeholder,
    'aria-label': label,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(e.target.value),
  };
  return multiline ? (
    <textarea {...shared} />
  ) : (
    <input {...shared} type={type} autoFocus={autoFocus} />
  );
}
