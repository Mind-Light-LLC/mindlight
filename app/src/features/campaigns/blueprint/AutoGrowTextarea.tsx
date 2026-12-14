import React from 'react';
import { controlInputStyle } from '@features/creation-studio';

export interface AutoGrowTextareaProps {
  id: string;
  value: string;
  ariaLabel: string;
  placeholder?: string;
  minRows?: number;
  tone: 'donor' | 'team';
  accent: string;
  onChange: (value: string) => void;
}

/**
 * Auto-growing textarea with zero internal scrollbars and distinct surface
 * tinting so donor-facing copy and internal team notes stand out immediately
 * against neutral form fields.
 */
export function AutoGrowTextarea({
  id,
  value,
  ariaLabel,
  placeholder,
  minRows = 3,
  tone,
  accent,
  onChange,
}: AutoGrowTextareaProps): JSX.Element {
  const ref = React.useRef<HTMLTextAreaElement | null>(null);

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, minRows * 24)}px`;
  }, [value, minRows]);

  const isTeam = tone === 'team';

  const surfaceStyle: React.CSSProperties = isTeam
    ? {
        background:
          'color-mix(in srgb, var(--ml-color-warning) 9%, var(--ml-color-bg-elevated, #ffffff))',
        border: '1px solid color-mix(in srgb, var(--ml-color-warning) 28%, transparent)',
        borderLeft: '3.5px solid var(--ml-color-warning)',
        color: 'var(--ml-color-text-primary, #0f172a)',
      }
    : {
        background: `color-mix(in srgb, ${accent} 6%, var(--ml-color-bg-elevated, #ffffff))`,
        border: `1px solid color-mix(in srgb, ${accent} 24%, transparent)`,
        borderLeft: `3.5px solid ${accent}`,
        color: 'var(--ml-color-text-primary, #0f172a)',
      };

  return (
    <textarea
      ref={ref}
      id={id}
      value={value}
      aria-label={ariaLabel}
      rows={minRows}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      style={{
        ...controlInputStyle,
        ...surfaceStyle,
        overflow: 'hidden',
        resize: 'none',
        lineHeight: 1.55,
        padding: '0.72rem 0.85rem',
        borderRadius: '12px',
        transition: 'border-color 140ms ease, background 140ms ease',
      }}
    />
  );
}
