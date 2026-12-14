import React, { type ButtonHTMLAttributes, type ReactNode } from 'react';
import { SETTINGS_SURFACE } from './settingsSurface';

export type SettingsCtaVariant = 'primary' | 'secondary' | 'emerald' | 'destructive';

const VARIANT_CLASS: Record<SettingsCtaVariant, string> = {
  primary: 'ml-glass-cta--gold-light',
  secondary: 'ml-glass-cta--outline-gold',
  emerald: 'ml-glass-cta--emerald',
  destructive: '',
};

/**
 * Danger treatment is inline (settings-local) rather than a marketing-CSS
 * class: the glass CTA sheet is shared with public pages and stays gold-only.
 */
const DESTRUCTIVE_STYLE: React.CSSProperties = {
  background: 'rgba(220, 38, 38, 0.08)',
  border: '1px solid rgba(220, 38, 38, 0.28)',
  color: '#b91c1c',
};

/**
 * Settings is white with neutral ink (2026-11-16), so its two everyday actions
 * drop the shared glass CTA's gold. The glass CTA sheet is shared with public
 * pages and stays gold there; these inline treatments are Settings-only, the
 * same way the danger treatment is. Primary is a solid ink fill read from the
 * Settings surface tokens, so a surface rendered outside the dialog falls back
 * to the same near-black.
 */
const PRIMARY_STYLE: React.CSSProperties = {
  background: 'var(--ml-glass-button-gold-bg-solid, #18181b)',
  border: '1px solid var(--ml-glass-button-gold-border, #18181b)',
  color: 'var(--ml-glass-button-gold-ink, #fafafa)',
  boxShadow: 'var(--ml-glass-button-gold-shadow, 0 1px 2px rgba(9, 9, 11, 0.12))',
};

const SECONDARY_STYLE: React.CSSProperties = {
  background: 'var(--ml-color-bg-elevated, #ffffff)',
  border: '1px solid var(--ml-color-border-strong, rgba(15, 23, 42, 0.16))',
  color: 'var(--ml-color-text-primary, #09090b)',
  boxShadow: 'none',
};

export type SettingsCtaButtonProps = {
  variant?: SettingsCtaVariant;
  /** `compact` = nav pill sizing; `marketing` = hero-style padding */
  size?: 'compact' | 'marketing';
  fullWidth?: boolean;
  icon?: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>;

export const SettingsCtaButton = ({
  variant = 'primary',
  size = 'marketing',
  fullWidth = false,
  icon = null,
  children,
  className = '',
  style,
  disabled = false,
  type = 'button',
  ...rest
}: SettingsCtaButtonProps) => {
  const sizeClass = size === 'compact' ? 'ml-glass-cta--nav-compact' : 'ml-glass-cta--marketing';
  return (
    <button
      type={type}
      disabled={disabled}
      className={['ml-glass-cta', sizeClass, VARIANT_CLASS[variant], className]
        .filter(Boolean)
        .join(' ')}
      style={{
        fontFamily: SETTINGS_SURFACE.font,
        width: fullWidth ? '100%' : 'auto',
        justifyContent: 'center',
        opacity: disabled ? 0.55 : 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
        ...(variant === 'primary' ? PRIMARY_STYLE : null),
        ...(variant === 'secondary' ? SECONDARY_STYLE : null),
        ...(variant === 'destructive' ? DESTRUCTIVE_STYLE : null),
        ...style,
      }}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
};
