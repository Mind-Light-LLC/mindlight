import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { useCalendly } from '../../contexts/CalendlyContext';
import { trackEvent } from '@lib/monitoring';

export type DemoButtonGlassTone = 'gold-dark' | 'gold-light' | 'emerald' | 'cyan' | 'charcoal';

const toneClass: Record<DemoButtonGlassTone, string> = {
  'gold-dark': 'ml-glass-cta--gold-dark',
  'gold-light': 'ml-glass-cta--gold-light',
  emerald: 'ml-glass-cta--emerald',
  cyan: 'ml-glass-cta--cyan',
  charcoal: 'ml-glass-cta--charcoal',
};

export interface DemoButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  /** Glass tint; default matches nav Log In on dark backgrounds. Ignored when `variant` is `secondary`. */
  tone?: DemoButtonGlassTone;
  /** Primary = accent-tinted glass; secondary = frosted outline on dark (like nav ghost CTAs). */
  variant?: 'primary' | 'secondary';
  /** When false, skip `ml-glass-cta--marketing` sizing (use with `ml-glass-cta--hero`, etc.). */
  marketingSize?: boolean;
}

/**
 * Opens the Calendly popup instead of navigating to /request-demo.
 * Default styling: glassmorphic pill aligned with the nav Log In control.
 */
const DemoButton = ({
  children,
  style,
  className = '',
  tone = 'gold-dark',
  variant = 'primary',
  marketingSize = true,
  onPointerEnter,
  onFocus,
  ...rest
}: DemoButtonProps) => {
  const { openCalendly, prefetchCalendly } = useCalendly();

  const toneOrOutline = variant === 'secondary' ? 'ml-glass-cta--outline-dark' : toneClass[tone];

  const glassClasses = [
    'ml-glass-cta',
    marketingSize ? 'ml-glass-cta--marketing' : '',
    toneOrOutline,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      onPointerEnter={(e) => {
        prefetchCalendly?.();
        onPointerEnter?.(e);
      }}
      onFocus={(e) => {
        prefetchCalendly?.();
        onFocus?.(e);
      }}
      onClick={(e) => {
        e.preventDefault();
        trackEvent('demo_requested');
        openCalendly();
      }}
      className={glassClasses}
      style={
        {
          cursor: 'pointer',
          borderStyle: 'solid',
          ...style,
        } as CSSProperties
      }
      {...rest}
    >
      {children}
    </button>
  );
};

export default DemoButton;
