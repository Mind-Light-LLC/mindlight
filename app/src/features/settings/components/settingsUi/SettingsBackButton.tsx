import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { SETTINGS_SURFACE } from './settingsSurface';

export type SettingsBackButtonProps = {
  onClick: () => void;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
};

/**
 * Outline glass control — matches nav / marketing secondary CTAs on light surfaces.
 */
export const SettingsBackButton = ({
  onClick,
  label = 'Back to settings',
  className = '',
  style,
}: SettingsBackButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    className={[
      'ml-glass-cta',
      'ml-glass-cta--nav-compact',
      'ml-glass-cta--outline-gold',
      className,
    ]
      .filter(Boolean)
      .join(' ')}
    style={{
      marginBottom: '1rem',
      gap: '0.35rem',
      fontFamily: SETTINGS_SURFACE.font,
      textTransform: 'none',
      letterSpacing: '0.04em',
      ...style,
    }}
  >
    <ChevronLeft size={18} aria-hidden />
    {label}
  </button>
);
