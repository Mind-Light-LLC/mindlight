import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import styles from './storePrimitives.module.css';

export type StatusPillTone = 'success' | 'warning' | 'neutral';
export type StatusPillSize = 'sm' | 'md';

export interface StatusPillProps {
  tone: StatusPillTone;
  icon?: LucideIcon;
  size?: StatusPillSize;
  /** Compact inline form without background fill (used in Store list rows). */
  bare?: boolean;
  className?: string;
  children: ReactNode;
}

const TONE_CLASS: Readonly<Record<StatusPillTone, string>> = {
  success: styles.pillSuccess,
  warning: styles.pillWarning,
  neutral: styles.pillNeutral,
};

/**
 * Light-surface status pill with AA-compliant text contrast on color-mix backgrounds.
 * Shared by Workspace Store and Settings > Workspace Store.
 */
export function StatusPill({
  tone,
  icon: Icon,
  size = 'md',
  bare = false,
  className,
  children,
}: StatusPillProps) {
  const sizeClass = bare ? styles.pillBare : size === 'sm' ? styles.pillSm : styles.pillMd;
  const iconSize = size === 'sm' || bare ? 10 : 11;
  const classes = [styles.pill, sizeClass, TONE_CLASS[tone], className].filter(Boolean).join(' ');

  return (
    <span className={classes} data-tone={tone} data-size={size}>
      {Icon ? (
        <Icon
          size={iconSize}
          aria-hidden="true"
          className={tone === 'success' ? styles.pillIconSuccess : styles.pillIcon}
        />
      ) : null}
      <span>{children}</span>
    </span>
  );
}
