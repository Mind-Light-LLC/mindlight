import React, { forwardRef } from 'react';
import { Link } from 'react-router';
import type { LucideIcon } from 'lucide-react';

/**
 * Icon-only button primitive.
 *
 * Enforces `aria-label` so icon-only controls stay accessible.
 * Use for close buttons inside modals, overflow menu triggers, toolbar
 * buttons, and any place a square/circular icon control is needed.
 *
 * ```tsx
 * <IconButton icon={X} aria-label="Close modal" onClick={onClose} />
 * ```
 */

export type IconButtonVariant = 'default' | 'primary' | 'ghost' | 'danger';
export type IconButtonSize = 'xs' | 'sm' | 'md' | 'lg';
export type IconButtonShape = 'square' | 'circle';

type NativeButtonProps = Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'type' | 'aria-label'
>;

export interface IconButtonProps extends NativeButtonProps {
  icon: LucideIcon;
  'aria-label': string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  shape?: IconButtonShape;
  active?: boolean;
  as?: 'button' | 'a';
  href?: string;
  to?: string;
  target?: string;
  rel?: string;
}

const SIZE_MAP: Record<IconButtonSize, { box: number; icon: number }> = {
  xs: { box: 24, icon: 14 },
  sm: { box: 32, icon: 16 },
  md: { box: 40, icon: 20 },
  lg: { box: 48, icon: 24 },
};

interface VariantStyle {
  background: string;
  color: string;
  border: string;
  hoverBackground: string;
  hoverColor: string;
  activeBackground: string;
}

const VARIANT_MAP: Record<IconButtonVariant, VariantStyle> = {
  default: {
    background: 'rgba(255,255,255,0.05)',
    color: 'rgba(255,255,255,0.75)',
    border: '1px solid rgba(255,255,255,0.1)',
    hoverBackground: 'rgba(255,255,255,0.1)',
    hoverColor: '#ffffff',
    activeBackground: 'rgba(212,175,55,0.15)',
  },
  primary: {
    background: 'rgba(212,175,55,0.15)',
    color: '#D4AF37',
    border: '1px solid rgba(212,175,55,0.3)',
    hoverBackground: 'rgba(212,175,55,0.25)',
    hoverColor: '#D4AF37',
    activeBackground: 'rgba(212,175,55,0.3)',
  },
  ghost: {
    background: 'transparent',
    color: 'rgba(255,255,255,0.6)',
    border: '1px solid transparent',
    hoverBackground: 'rgba(255,255,255,0.06)',
    hoverColor: '#ffffff',
    activeBackground: 'rgba(255,255,255,0.1)',
  },
  danger: {
    background: 'rgba(239,68,68,0.1)',
    color: '#EF4444',
    border: '1px solid rgba(239,68,68,0.25)',
    hoverBackground: 'rgba(239,68,68,0.2)',
    hoverColor: '#FCA5A5',
    activeBackground: 'rgba(239,68,68,0.3)',
  },
};

export const IconButton = forwardRef<HTMLButtonElement | HTMLAnchorElement, IconButtonProps>(
  (props, ref) => {
    const {
      icon: Icon,
      variant = 'default',
      size = 'md',
      shape = 'square',
      active = false,
      disabled = false,
      as = 'button',
      href,
      to,
      target,
      rel,
      style,
      onMouseEnter,
      onMouseLeave,
      onFocus,
      onBlur,
      'aria-label': ariaLabel,
      ...rest
    } = props;

    const dims = SIZE_MAP[size];
    const palette = VARIANT_MAP[variant];
    const [isHover, setIsHover] = React.useState(false);
    const [isFocus, setIsFocus] = React.useState(false);

    const resolvedBackground = active
      ? palette.activeBackground
      : isHover && !disabled
        ? palette.hoverBackground
        : palette.background;
    const resolvedColor = isHover && !disabled ? palette.hoverColor : palette.color;

    const mergedStyle: React.CSSProperties = {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: dims.box,
      height: dims.box,
      borderRadius: shape === 'circle' ? '50%' : '8px',
      background: resolvedBackground,
      color: resolvedColor,
      border: palette.border,
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.45 : 1,
      padding: 0,
      textDecoration: 'none',
      transition: 'background 120ms ease, color 120ms ease, box-shadow 120ms ease',
      boxShadow: isFocus ? '0 0 0 3px rgba(212,175,55,0.35)' : 'none',
      outline: 'none',
      ...style,
    };

    const body = <Icon size={dims.icon} aria-hidden="true" />;

    const commonHandlers = {
      onMouseEnter: (e: React.MouseEvent) => {
        setIsHover(true);
        onMouseEnter?.(e as never);
      },
      onMouseLeave: (e: React.MouseEvent) => {
        setIsHover(false);
        onMouseLeave?.(e as never);
      },
      onFocus: (e: React.FocusEvent) => {
        setIsFocus(true);
        onFocus?.(e as never);
      },
      onBlur: (e: React.FocusEvent) => {
        setIsFocus(false);
        onBlur?.(e as never);
      },
    };

    if (as === 'a' || to || href) {
      if (to) {
        return (
          <Link
            ref={ref as React.Ref<HTMLAnchorElement>}
            to={to}
            aria-label={ariaLabel}
            aria-disabled={disabled || undefined}
            style={mergedStyle}
            target={target}
            rel={rel}
            {...commonHandlers}
          >
            {body}
          </Link>
        );
      }
      return (
        <a
          ref={ref as React.Ref<HTMLAnchorElement>}
          href={disabled ? undefined : href}
          aria-label={ariaLabel}
          aria-disabled={disabled || undefined}
          style={mergedStyle}
          target={target}
          rel={rel}
          {...commonHandlers}
        >
          {body}
        </a>
      );
    }

    return (
      <button
        ref={ref as React.Ref<HTMLButtonElement>}
        type="button"
        aria-label={ariaLabel}
        aria-pressed={active || undefined}
        disabled={disabled}
        style={mergedStyle}
        {...commonHandlers}
        {...rest}
      >
        {body}
      </button>
    );
  },
);

IconButton.displayName = 'IconButton';
