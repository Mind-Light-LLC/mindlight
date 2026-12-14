import React, { createContext, useContext, useEffect, useId } from 'react';
import { X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { IconButton } from '../IconButton';

/**
 * Lets `Modal.Header` hand its title element id back to the dialog, so
 * `aria-labelledby` is wired by construction instead of by every caller
 * remembering to pass one.
 */
export const ModalTitleContext = createContext<((id: string | null) => void) | null>(null);

// ─── Header ────────────────────────────────────────────────────────────────

export interface ModalHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: LucideIcon;
  onClose?: () => void;
  children?: React.ReactNode;
}

export const ModalHeader: React.FC<ModalHeaderProps> = ({
  title,
  subtitle,
  icon: Icon,
  onClose,
  children,
}) => {
  const titleId = useId();
  const registerTitle = useContext(ModalTitleContext);

  useEffect(() => {
    if (!registerTitle) return undefined;
    registerTitle(titleId);
    return () => registerTitle(null);
  }, [registerTitle, titleId]);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: '1rem',
        padding: '1.5rem 1.5rem 0.75rem',
        borderBottom: '1px solid rgba(0,0,0,0.08)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
        {Icon && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 40,
              height: 40,
              borderRadius: 12,
              background: 'rgba(212,175,55,0.15)',
              color: '#D4AF37',
              flexShrink: 0,
            }}
          >
            <Icon size={22} aria-hidden="true" />
          </div>
        )}
        <div style={{ minWidth: 0, paddingBottom: '0.75rem' }}>
          <h2
            id={titleId}
            style={{
              margin: 0,
              fontSize: '1.15rem',
              fontWeight: 800,
              letterSpacing: '-0.01em',
              lineHeight: 1.3,
            }}
          >
            {title}
          </h2>
          {subtitle && (
            <p
              style={{
                margin: '0.25rem 0 0',
                fontSize: '0.85rem',
                opacity: 0.65,
                lineHeight: 1.45,
              }}
            >
              {subtitle}
            </p>
          )}
        </div>
      </div>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexShrink: 0 }}>
        {children}
        {onClose && (
          <IconButton icon={X} aria-label="Close" variant="ghost" size="sm" onClick={onClose} />
        )}
      </div>
    </div>
  );
};

ModalHeader.displayName = 'Modal.Header';

// ─── Body ──────────────────────────────────────────────────────────────────

export interface ModalBodyProps {
  children: React.ReactNode;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  scrollable?: boolean;
  className?: string;
}

const PADDING_MAP: Record<NonNullable<ModalBodyProps['padding']>, string> = {
  none: '0',
  sm: '0.75rem 1.25rem',
  md: '1.25rem 1.5rem',
  lg: '1.75rem 2rem',
};

export const ModalBody: React.FC<ModalBodyProps> = ({
  children,
  padding = 'md',
  scrollable = true,
  className,
}) => (
  <div
    className={className}
    style={{
      flex: 1,
      padding: PADDING_MAP[padding],
      overflowY: scrollable ? 'auto' : 'visible',
      minHeight: 0,
    }}
  >
    {children}
  </div>
);

ModalBody.displayName = 'Modal.Body';

// ─── Footer ────────────────────────────────────────────────────────────────

export interface ModalFooterProps {
  children: React.ReactNode;
  align?: 'start' | 'center' | 'end' | 'between';
  sticky?: boolean;
  className?: string;
}

const ALIGN_MAP: Record<
  NonNullable<ModalFooterProps['align']>,
  React.CSSProperties['justifyContent']
> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  between: 'space-between',
};

export const ModalFooter: React.FC<ModalFooterProps> = ({
  children,
  align = 'end',
  sticky = true,
  className,
}) => (
  <div
    className={className}
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: ALIGN_MAP[align],
      gap: '0.75rem',
      padding: '1rem 1.5rem',
      borderTop: '1px solid rgba(0,0,0,0.08)',
      position: sticky ? 'sticky' : 'static',
      bottom: 0,
      background: 'inherit',
    }}
  >
    {children}
  </div>
);

ModalFooter.displayName = 'Modal.Footer';
