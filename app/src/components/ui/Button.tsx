import React from 'react';
import { Link } from 'react-router';
import { theme } from '@styles/theme';
import { getGlassButtonStyle } from './buttonStyles';

const glassVariantClass: Record<string, string> = {
  primary: 'ml-glass-cta--gold-dark',
  secondary: 'ml-glass-cta--outline-dark',
  outline: 'ml-glass-cta--outline-gold',
};

interface ButtonProps extends React.HTMLAttributes<HTMLElement> {
  variant?: string;
  to?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export const Button = ({
  children,
  variant = 'primary',
  to,
  onClick,
  style = {},
  className = '',
  icon = null,
  disabled = false,
  ...props
}: ButtonProps) => {
  const useGlassClasses = variant !== 'glass';

  const baseStyle = useGlassClasses
    ? {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.5rem',
        textDecoration: 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        borderStyle: 'solid',
        ...style,
      }
    : {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.5rem',
        padding: '1rem 2.5rem',
        borderRadius: theme.borderRadius.md,
        textDecoration: 'none',
        fontSize: '0.8rem',
        fontWeight: '800',
        letterSpacing: '0.08em',
        fontFamily: theme.fonts.primary,
        transition: 'all 0.3s ease',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        border: 'none',
        ...getGlassButtonStyle({ tone: 'gold' }),
        ...style,
      };

  const glassClass = useGlassClasses
    ? `ml-glass-cta ml-glass-cta--marketing ${glassVariantClass[variant] ?? glassVariantClass.primary}`
    : '';

  const mergedClassName = [glassClass, className].filter(Boolean).join(' ');
  const mergedStyle = baseStyle;

  const content = (
    <>
      {children}
      {icon && <span style={{ fontSize: '1.1rem' }}>{icon}</span>}
    </>
  );

  if (to && !disabled) {
    return (
      <Link to={to} style={mergedStyle} className={mergedClassName} {...props}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      style={mergedStyle}
      className={mergedClassName}
      disabled={disabled}
      {...props}
    >
      {content}
    </button>
  );
};
