import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { accentCta, type AccentCta } from '@styles/accentCta';
import { EmptyStateCard } from './EmptyStateCard';

/**
 * Canonical empty / zero-state surface.
 *
 * Replaces 6 hand-rolled empty states (PhilEmptyState, PhilEmptyWorkspace,
 * PhilEmptyStateSections, GrantFinancialEmptyState, DashboardEmptyState,
 * MapSectorEmptyOverlay).
 *
 * ```tsx
 * <EmptyState
 *   icon={Inbox}
 *   title="No conversations yet"
 *   description="Start a conversation with Phil to get strategic guidance."
 *   primaryAction={{ label: 'Ask Phil', icon: Sparkles, onClick: openPhil }}
 *   secondaryAction={{ label: 'Learn more', onClick: openDocs }}
 * />
 * ```
 */

export type EmptyStateVariant = 'default' | 'info' | 'success' | 'error';
/** `card` fits a one-row grid card (172px): icon, heading, one sentence, one action. */
export type EmptyStateSize = 'sm' | 'md' | 'lg' | 'card';
/**
 * Surface the empty state is painted on. `dark` (default) suits Phil's glass
 * panels; `light` suits the finance workspace and other white surfaces. This
 * exists because the component originally hardcoded near-white text, which is
 * invisible on a light background.
 */
export type EmptyStateSurface = 'dark' | 'light';

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
  icon?: LucideIcon;
  'aria-label'?: string;
}

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: React.ReactNode;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  size?: EmptyStateSize;
  variant?: EmptyStateVariant;
  surface?: EmptyStateSurface;
  /**
   * Hex accent for the primary action, when this empty state belongs to a
   * workspace that owns a colour. Programs passes its emerald so "Create
   * program" reads as the tab it is in rather than as brand gold. Omit it
   * anywhere else and the button stays the brand pill.
   *
   * A hex, not a CSS variable: the fill and its label have to be chosen
   * together (white fails the text bar on the Programs emerald at 3.77:1) and
   * that is a measurement CSS cannot make. See `@styles/accentCta`.
   */
  accent?: string;
  className?: string;
  style?: React.CSSProperties;
}

const VARIANT_ICON_TINT: Record<
  EmptyStateSurface,
  Record<EmptyStateVariant, { bg: string; color: string }>
> = {
  dark: {
    default: { bg: 'rgba(212,175,55,0.14)', color: '#D4AF37' },
    info: { bg: 'rgba(59,130,246,0.14)', color: '#93C5FD' },
    success: { bg: 'rgba(34,197,94,0.14)', color: '#86EFAC' },
    error: { bg: 'rgba(239,68,68,0.14)', color: '#FCA5A5' },
  },
  light: {
    default: { bg: 'rgba(212,175,55,0.16)', color: '#B4881B' },
    info: { bg: 'rgba(37,99,235,0.12)', color: '#2563EB' },
    success: { bg: 'rgba(16,185,129,0.14)', color: '#059669' },
    error: { bg: 'rgba(225,29,72,0.12)', color: '#E11D48' },
  },
};

/** Text colors per surface. Dark keeps the original near-white treatment. */
const SURFACE_TEXT: Record<
  EmptyStateSurface,
  {
    title: string;
    descColor: string;
    descOpacity: number;
    secondaryText: string;
    secondaryBorder: string;
  }
> = {
  dark: {
    title: '#F5F5F7',
    descColor: '#F5F5F7',
    descOpacity: 0.7,
    secondaryText: 'rgba(255,255,255,0.75)',
    secondaryBorder: 'rgba(255,255,255,0.2)',
  },
  // `light` no longer means "light-coloured text tokens", it means "sits on the
  // workspace surface", and that surface follows the scene now. Hardcoding
  // #16211d here put near-black title text on the evening ground: the "No
  // donations yet" heading was practically invisible. `dark` stays literal
  // because it is used on panels that are dark in BOTH scenes.
  light: {
    title: 'var(--ml-color-text-primary, #16211d)',
    descColor: 'var(--ml-color-text-muted, #55635d)',
    descOpacity: 1,
    secondaryText: 'var(--ml-color-text-muted, #55635d)',
    secondaryBorder: 'var(--ml-color-border-subtle, rgba(22,33,29,0.16))',
  },
};

const SIZES: Record<
  EmptyStateSize,
  { iconBox: number; iconSize: number; titleSize: string; descSize: string; pad: string }
> = {
  sm: {
    iconBox: 44,
    iconSize: 22,
    titleSize: '0.95rem',
    descSize: '0.8rem',
    pad: '1.25rem 1rem',
  },
  md: {
    iconBox: 64,
    iconSize: 30,
    titleSize: '1.1rem',
    descSize: '0.9rem',
    pad: '2rem 1.5rem',
  },
  lg: {
    iconBox: 84,
    iconSize: 40,
    titleSize: '1.3rem',
    descSize: '1rem',
    pad: '3rem 2rem',
  },
  card: {
    iconBox: 26,
    iconSize: 14,
    titleSize: '0.92rem',
    descSize: '0.75rem',
    pad: '0',
  },
};

/**
 * The brand-gold pill: what a primary action looks like unless the caller names
 * an accent. This stays the default because most empty states are not inside a
 * workspace that owns a colour.
 */
const GOLD_CTA_FILL =
  'linear-gradient(135deg, rgba(255, 248, 224, 0.92) 0%, rgba(244, 208, 80, 0.92) 42%, rgba(212, 175, 55, 0.88) 100%)';
const GOLD_CTA_INK = '#1a1a1a';
const GOLD_CTA_BORDER = 'rgba(212,175,55,0.4)';

const renderAction = (
  action: EmptyStateAction,
  variant: 'primary' | 'secondary',
  surface: EmptyStateSurface,
  cta: AccentCta | null,
  compact = false,
) => {
  const Icon = action.icon;
  const isPrimary = variant === 'primary';
  const text = SURFACE_TEXT[surface];
  return (
    <button
      key={action.label}
      type="button"
      data-ml-action={isPrimary ? 'empty_state.primary_cta' : 'empty_state.secondary_cta'}
      onClick={action.onClick}
      aria-label={action['aria-label'] ?? action.label}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: compact ? '0.3rem' : '0.45rem',
        padding: compact ? '0.28rem 0.7rem' : '0.55rem 1.1rem',
        borderRadius: '999px',
        fontSize: compact ? '0.72rem' : '0.82rem',
        fontWeight: 700,
        letterSpacing: '0.02em',
        cursor: 'pointer',
        background: isPrimary ? (cta?.fill ?? GOLD_CTA_FILL) : 'transparent',
        color: isPrimary ? (cta?.ink ?? GOLD_CTA_INK) : text.secondaryText,
        // The primary border matches its own fill, so a solid accent pill reads
        // as one shape. The secondary keeps its neutral hairline, tinted by the
        // accent when there is one so the pair reads as a set (the label stays
        // muted: accent text on the morning paper does not clear the text bar
        // for every accent, the fill behind it does).
        border: isPrimary
          ? `1px solid ${cta?.fill ?? GOLD_CTA_BORDER}`
          : `1px solid ${cta?.borderSoft ?? text.secondaryBorder}`,
        transition: 'background 150ms ease, color 150ms ease, border-color 150ms ease',
      }}
    >
      {Icon && <Icon size={14} aria-hidden="true" />}
      {action.label}
    </button>
  );
};

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  size = 'md',
  variant = 'default',
  surface = 'dark',
  accent,
  className,
  style,
}) => {
  const sizes = SIZES[size];
  const tint = VARIANT_ICON_TINT[surface][variant];
  const text = SURFACE_TEXT[surface];
  const cta = accentCta(accent);
  if (size === 'card') {
    const actions =
      primaryAction || secondaryAction ? (
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.2rem' }}>
          {primaryAction ? renderAction(primaryAction, 'primary', surface, cta, true) : null}
          {secondaryAction ? renderAction(secondaryAction, 'secondary', surface, cta, true) : null}
        </div>
      ) : null;
    return (
      <EmptyStateCard
        className={className}
        style={style}
        icon={Icon}
        iconBox={sizes.iconBox}
        iconSize={sizes.iconSize}
        titleSize={sizes.titleSize}
        descSize={sizes.descSize}
        title={title}
        description={description}
        titleColor={text.title}
        descColor={text.descColor}
        descOpacity={text.descOpacity}
        tintBg={tint.bg}
        tintColor={tint.color}
        actions={actions}
      />
    );
  }
  return (
    <div
      className={className}
      role="status"
      aria-live="polite"
      data-ph-safe=""
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: sizes.pad,
        color: text.title,
        ...style,
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: sizes.iconBox,
          height: sizes.iconBox,
          borderRadius: '50%',
          background: tint.bg,
          color: tint.color,
          marginBottom: '1rem',
        }}
      >
        <Icon size={sizes.iconSize} aria-hidden="true" />
      </div>
      <div
        style={{
          fontSize: sizes.titleSize,
          fontWeight: 800,
          letterSpacing: '-0.01em',
          marginBottom: description ? '0.4rem' : '0.75rem',
        }}
      >
        {title}
      </div>
      {description && (
        <div
          style={{
            fontSize: sizes.descSize,
            color: text.descColor,
            opacity: text.descOpacity,
            maxWidth: '42ch',
            lineHeight: 1.5,
            marginBottom: primaryAction || secondaryAction ? '1.1rem' : 0,
          }}
        >
          {description}
        </div>
      )}
      {(primaryAction || secondaryAction) && (
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          {primaryAction && renderAction(primaryAction, 'primary', surface, cta)}
          {secondaryAction && renderAction(secondaryAction, 'secondary', surface, cta)}
        </div>
      )}
    </div>
  );
};
