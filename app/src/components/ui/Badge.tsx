import React from 'react';
import type { LucideIcon } from 'lucide-react';

/**
 * Inline status indicator / tag.
 *
 * Use for status chips, category tags, counts on tabs, role pills.
 *
 * ```tsx
 * <Badge variant="success" icon={Check}>Active</Badge>
 * <Badge variant="neutral" dot>Draft</Badge>
 * <Badge variant="gold" size="xs">Pro</Badge>
 * ```
 */

export type BadgeVariant =
  'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'gold' | 'purple' | 'outline';

export type BadgeSize = 'xs' | 'sm' | 'md';

export interface BadgeProps {
  variant?: BadgeVariant;
  size?: BadgeSize;
  icon?: LucideIcon;
  dot?: boolean;
  className?: string;
  style?: React.CSSProperties;
  'aria-label'?: string;
  children: React.ReactNode;
}

interface VariantPalette {
  background: string;
  color: string;
  border: string;
  dot: string;
}

const VARIANTS: Record<BadgeVariant, VariantPalette> = {
  neutral: {
    background: 'rgba(255,255,255,0.08)',
    color: 'rgba(255,255,255,0.75)',
    border: '1px solid rgba(255,255,255,0.12)',
    dot: 'rgba(255,255,255,0.55)',
  },
  info: {
    background: 'rgba(59,130,246,0.12)',
    color: '#93C5FD',
    border: '1px solid rgba(59,130,246,0.3)',
    dot: '#3B82F6',
  },
  success: {
    background: 'rgba(34,197,94,0.12)',
    color: '#86EFAC',
    border: '1px solid rgba(34,197,94,0.3)',
    dot: '#22C55E',
  },
  warning: {
    background: 'rgba(245,158,11,0.14)',
    color: '#FCD34D',
    border: '1px solid rgba(245,158,11,0.32)',
    dot: '#F59E0B',
  },
  danger: {
    background: 'rgba(239,68,68,0.12)',
    color: '#FCA5A5',
    border: '1px solid rgba(239,68,68,0.3)',
    dot: '#EF4444',
  },
  gold: {
    background: 'rgba(212,175,55,0.14)',
    color: '#F4D050',
    border: '1px solid rgba(212,175,55,0.34)',
    dot: '#D4AF37',
  },
  purple: {
    background: 'rgba(139,92,246,0.14)',
    color: '#C4B5FD',
    border: '1px solid rgba(139,92,246,0.3)',
    dot: '#8B5CF6',
  },
  outline: {
    background: 'transparent',
    color: 'rgba(255,255,255,0.7)',
    border: '1px solid rgba(255,255,255,0.2)',
    dot: 'rgba(255,255,255,0.55)',
  },
};

const SIZES: Record<
  BadgeSize,
  { paddingY: string; paddingX: string; fontSize: string; iconSize: number; dotSize: number }
> = {
  xs: { paddingY: '2px', paddingX: '6px', fontSize: '0.65rem', iconSize: 10, dotSize: 5 },
  sm: { paddingY: '3px', paddingX: '8px', fontSize: '0.72rem', iconSize: 12, dotSize: 6 },
  md: { paddingY: '4px', paddingX: '10px', fontSize: '0.8rem', iconSize: 14, dotSize: 7 },
};

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  size = 'sm',
  icon: Icon,
  dot = false,
  className,
  style,
  children,
  'aria-label': ariaLabel,
}) => {
  const palette = VARIANTS[variant];
  const sizes = SIZES[size];

  const rootStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: `${sizes.paddingY} ${sizes.paddingX}`,
    background: palette.background,
    color: palette.color,
    border: palette.border,
    borderRadius: '999px',
    fontSize: sizes.fontSize,
    fontWeight: 600,
    letterSpacing: '0.02em',
    lineHeight: 1.25,
    whiteSpace: 'nowrap',
    ...style,
  };

  return (
    <span
      className={className}
      style={rootStyle}
      role="status"
      aria-label={ariaLabel}
      data-variant={variant}
    >
      {dot && (
        <span
          aria-hidden="true"
          style={{
            display: 'inline-block',
            width: sizes.dotSize,
            height: sizes.dotSize,
            borderRadius: '50%',
            background: palette.dot,
            flexShrink: 0,
          }}
        />
      )}
      {Icon && !dot && <Icon size={sizes.iconSize} aria-hidden="true" />}
      {children}
    </span>
  );
};
