import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import styles from './storePrimitives.module.css';

export type StoreCalloutTone = 'success' | 'neutral';

export interface StoreCalloutProps {
  tone: StoreCalloutTone;
  icon: LucideIcon;
  className?: string;
  children: ReactNode;
}

/**
 * Supporting callout rendered as a `<span role="note">` so it is valid HTML
 * both standalone and inside a SettingsRow description `<p>`.
 */
export function StoreCallout({ tone, icon: Icon, className, children }: StoreCalloutProps) {
  const toneClass = tone === 'success' ? styles.calloutSuccess : styles.calloutNeutral;
  const classes = [styles.callout, toneClass, className].filter(Boolean).join(' ');

  return (
    <span role="note" className={classes} data-tone={tone}>
      <Icon size={15} aria-hidden="true" className={styles.calloutIcon} />
      <span>{children}</span>
    </span>
  );
}
