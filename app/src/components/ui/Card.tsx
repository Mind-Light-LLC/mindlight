import React, { forwardRef } from 'react';

/**
 * Generic surface primitive with compound slots.
 *
 * Replaces ~47 hand-rolled *Card.tsx variants across the repo with a single
 * composable surface that supports elevated, glass, outlined, and muted
 * looks.
 *
 * ```tsx
 * <Card variant="elevated" interactive onClick={open}>
 *   <Card.Header title="Grant summary" />
 *   <Card.Body>...</Card.Body>
 *   <Card.Footer>
 *     <Button>Open</Button>
 *   </Card.Footer>
 * </Card>
 * ```
 */

export type CardVariant = 'default' | 'elevated' | 'glass' | 'outlined' | 'muted';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';
export type CardAs = 'div' | 'article' | 'section' | 'a' | 'button';

type RootHandlerProps = {
  onClick?: (e: React.MouseEvent) => void;
  onKeyDown?: (e: React.KeyboardEvent) => void;
};

export interface CardProps extends RootHandlerProps {
  variant?: CardVariant;
  interactive?: boolean;
  as?: CardAs;
  href?: string;
  target?: string;
  rel?: string;
  padding?: CardPadding;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
  'aria-label'?: string;
}

interface VariantPalette {
  background: string;
  color: string;
  border: string;
  shadow: string;
  hoverBackground: string;
  hoverBorder: string;
  hoverShadow: string;
}

const VARIANTS: Record<CardVariant, VariantPalette> = {
  default: {
    background: 'rgba(255,255,255,0.02)',
    color: '#F5F5F7',
    border: '1px solid rgba(255,255,255,0.06)',
    shadow: 'none',
    hoverBackground: 'rgba(255,255,255,0.04)',
    hoverBorder: '1px solid rgba(255,255,255,0.12)',
    hoverShadow: '0 8px 24px rgba(0,0,0,0.25)',
  },
  elevated: {
    background: 'rgba(255,255,255,0.03)',
    color: '#F5F5F7',
    border: '1px solid rgba(255,255,255,0.08)',
    shadow: '0 6px 18px rgba(0,0,0,0.2)',
    hoverBackground: 'rgba(255,255,255,0.06)',
    hoverBorder: '1px solid rgba(255,255,255,0.14)',
    hoverShadow: '0 14px 32px rgba(0,0,0,0.32)',
  },
  glass: {
    background: 'linear-gradient(180deg, rgba(26,26,32,0.72) 0%, rgba(12,12,18,0.68) 100%)',
    color: '#F5EFE0',
    border: '1px solid rgba(255,255,255,0.1)',
    shadow: '0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)',
    hoverBackground: 'linear-gradient(180deg, rgba(28,28,36,0.78) 0%, rgba(14,14,22,0.74) 100%)',
    hoverBorder: '1px solid rgba(255,255,255,0.18)',
    hoverShadow: '0 14px 32px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.12)',
  },
  outlined: {
    background: 'transparent',
    color: '#F5F5F7',
    border: '1px solid rgba(255,255,255,0.12)',
    shadow: 'none',
    hoverBackground: 'rgba(255,255,255,0.03)',
    hoverBorder: '1px solid rgba(212,175,55,0.3)',
    hoverShadow: '0 8px 24px rgba(212,175,55,0.08)',
  },
  muted: {
    background: 'rgba(255,255,255,0.015)',
    color: 'rgba(255,255,255,0.7)',
    border: '1px solid rgba(255,255,255,0.04)',
    shadow: 'none',
    hoverBackground: 'rgba(255,255,255,0.03)',
    hoverBorder: '1px solid rgba(255,255,255,0.08)',
    hoverShadow: 'none',
  },
};

const PADDING_MAP: Record<CardPadding, string> = {
  none: '0',
  sm: '0.75rem',
  md: '1.25rem',
  lg: '1.75rem',
};

const CardRoot = forwardRef<HTMLElement, CardProps>((props, ref) => {
  const {
    variant = 'default',
    interactive = false,
    as,
    href,
    target,
    rel,
    padding = 'md',
    className,
    style,
    children,
    onClick,
    onKeyDown,
    'aria-label': ariaLabel,
  } = props;

  const [isHover, setIsHover] = React.useState(false);
  const [isFocus, setIsFocus] = React.useState(false);
  const palette = VARIANTS[variant];
  const active = interactive && (isHover || isFocus);

  const mergedStyle: React.CSSProperties = {
    display: 'block',
    background: active ? palette.hoverBackground : palette.background,
    color: palette.color,
    border: active ? palette.hoverBorder : palette.border,
    boxShadow: active ? palette.hoverShadow : palette.shadow,
    borderRadius: '16px',
    padding: PADDING_MAP[padding],
    transition: 'background 150ms ease, border-color 150ms ease, box-shadow 150ms ease',
    cursor: interactive ? 'pointer' : 'default',
    textDecoration: 'none',
    ...style,
  };

  const commonProps = {
    className,
    style: mergedStyle,
    onMouseEnter: () => setIsHover(true),
    onMouseLeave: () => setIsHover(false),
    onFocus: () => setIsFocus(true),
    onBlur: () => setIsFocus(false),
    'aria-label': ariaLabel,
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (interactive && onClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onClick(e as unknown as React.MouseEvent);
    }
    onKeyDown?.(e);
  };

  const resolvedAs: CardAs = as ?? (href ? 'a' : 'div');

  if (resolvedAs === 'a') {
    return (
      <a
        ref={ref as React.Ref<HTMLAnchorElement>}
        href={href}
        target={target}
        rel={rel}
        onClick={onClick}
        onKeyDown={handleKeyDown}
        {...commonProps}
      >
        {children}
      </a>
    );
  }

  if (resolvedAs === 'button') {
    return (
      <button
        ref={ref as React.Ref<HTMLButtonElement>}
        type="button"
        onClick={onClick}
        onKeyDown={handleKeyDown}
        {...commonProps}
      >
        {children}
      </button>
    );
  }

  const Tag = resolvedAs as 'div' | 'article' | 'section';
  const tagRef = ref as React.Ref<HTMLDivElement>;
  return (
    <Tag
      ref={tagRef}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={interactive ? onClick : undefined}
      onKeyDown={interactive ? handleKeyDown : onKeyDown}
      {...commonProps}
    >
      {children}
    </Tag>
  );
});

CardRoot.displayName = 'Card';

// ─── Header ────────────────────────────────────────────────────────────────

export interface CardHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  divider?: boolean;
  className?: string;
}

const CardHeader: React.FC<CardHeaderProps> = ({
  title,
  subtitle,
  action,
  divider = false,
  className,
}) => (
  <div
    className={className}
    style={{
      display: 'flex',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: '1rem',
      paddingBottom: divider ? '0.75rem' : '0.5rem',
      marginBottom: divider ? '0.75rem' : 0,
      borderBottom: divider ? '1px solid rgba(255,255,255,0.08)' : 'none',
    }}
  >
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: '0.98rem', fontWeight: 700, lineHeight: 1.35 }}>{title}</div>
      {subtitle && (
        <div
          style={{
            fontSize: '0.78rem',
            opacity: 0.65,
            marginTop: '0.15rem',
            lineHeight: 1.45,
          }}
        >
          {subtitle}
        </div>
      )}
    </div>
    {action && <div style={{ flexShrink: 0 }}>{action}</div>}
  </div>
);

CardHeader.displayName = 'Card.Header';

// ─── Body ──────────────────────────────────────────────────────────────────

export interface CardBodyProps {
  children: React.ReactNode;
  className?: string;
}

const CardBody: React.FC<CardBodyProps> = ({ children, className }) => (
  <div className={className}>{children}</div>
);

CardBody.displayName = 'Card.Body';

// ─── Footer ────────────────────────────────────────────────────────────────

export interface CardFooterProps {
  children: React.ReactNode;
  align?: 'start' | 'center' | 'end' | 'between';
  divider?: boolean;
  className?: string;
}

const FOOTER_ALIGN: Record<NonNullable<CardFooterProps['align']>, string> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  between: 'space-between',
};

const CardFooter: React.FC<CardFooterProps> = ({
  children,
  align = 'end',
  divider = false,
  className,
}) => (
  <div
    className={className}
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: FOOTER_ALIGN[align],
      gap: '0.5rem',
      paddingTop: divider ? '0.75rem' : '0.5rem',
      marginTop: divider ? '0.75rem' : '0.5rem',
      borderTop: divider ? '1px solid rgba(255,255,255,0.08)' : 'none',
    }}
  >
    {children}
  </div>
);

CardFooter.displayName = 'Card.Footer';

interface CardCompound extends React.ForwardRefExoticComponent<
  CardProps & React.RefAttributes<HTMLElement>
> {
  Header: typeof CardHeader;
  Body: typeof CardBody;
  Footer: typeof CardFooter;
}

const Card = CardRoot as unknown as CardCompound;
Card.Header = CardHeader;
Card.Body = CardBody;
Card.Footer = CardFooter;

export { Card };
