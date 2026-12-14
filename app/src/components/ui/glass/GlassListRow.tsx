import React from 'react';
import { ChevronRight } from 'lucide-react';
import { radius as radiusScale } from '@styles/tokens';
import glassStyles from './glass.module.css';
import styles from './glassListRow.module.css';

/**
 * Glass-tier row for directory and pipeline lists.
 *
 * The glass skin of ListRow (src/components/ui/ListRow.tsx is the API model):
 * leading / title / subtitle / value / trailing, with a default chevron when
 * the row is clickable so interactivity is visible at rest (foundation rule).
 * Hover lift animates transform only; scene dark mode is inherited from the
 * --ml-glass-surface-* contract.
 */

export interface GlassListRowProps {
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Right-aligned value column (amounts, counts, dates). */
  value?: React.ReactNode;
  /** Overrides the default chevron shown on clickable rows. */
  trailing?: React.ReactNode;
  onClick?: () => void;
  selected?: boolean;
  dense?: boolean;
  as?: 'li' | 'div' | 'button';
  className?: string;
  style?: React.CSSProperties;
  'aria-label'?: string;
  'data-testid'?: string;
}

export function GlassListRow({
  leading,
  title,
  subtitle,
  value,
  trailing,
  onClick,
  selected = false,
  dense = false,
  as,
  className,
  style,
  'aria-label': ariaLabel,
  'data-testid': testId,
}: GlassListRowProps): JSX.Element {
  const interactive = Boolean(onClick);
  const Component = as ?? (interactive ? 'button' : 'div');
  const resolvedTrailing =
    trailing ??
    (interactive ? (
      <ChevronRight size={dense ? 14 : 16} aria-hidden className={styles.chevron} />
    ) : null);

  const classes = [
    styles.row,
    interactive ? styles.clickable : '',
    interactive ? glassStyles.focusable : '',
    selected ? styles.selected : '',
    className || '',
  ]
    .filter(Boolean)
    .join(' ');

  const rootStyle: React.CSSProperties = {
    padding: dense ? '0.55rem 0.8rem' : '0.85rem 1rem',
    borderRadius: radiusScale.lg,
    fontSize: dense ? '0.85rem' : '0.95rem',
    ...style,
  };

  const content = (
    <>
      {leading && <span className={styles.leading}>{leading}</span>}
      <span className={styles.body}>
        <span className={styles.title} style={{ display: 'block' }}>
          {title}
        </span>
        {subtitle && (
          <span
            className={styles.subtitle}
            style={{ display: 'block', fontSize: dense ? '0.72rem' : '0.78rem' }}
          >
            {subtitle}
          </span>
        )}
      </span>
      {value !== undefined && value !== null && <span className={styles.value}>{value}</span>}
      {resolvedTrailing && <span className={styles.trailing}>{resolvedTrailing}</span>}
    </>
  );

  const shared = {
    className: classes,
    style: rootStyle,
    'aria-label': ariaLabel,
    'data-testid': testId,
  };

  if (Component === 'button') {
    return (
      <button type="button" aria-pressed={selected || undefined} onClick={onClick} {...shared}>
        {content}
      </button>
    );
  }

  if (Component === 'li') {
    return (
      <li onClick={onClick} {...shared}>
        {content}
      </li>
    );
  }

  return (
    <div
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        interactive
          ? (event: React.KeyboardEvent<HTMLDivElement>) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      {...shared}
    >
      {content}
    </div>
  );
}
