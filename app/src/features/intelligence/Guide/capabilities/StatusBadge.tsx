import styles from './gallery.module.css';
import type { GuideCapabilityStatus } from './types';

/**
 * Says whether the capability is live TODAY. It is the one label on the card a
 * reader is entitled to trust literally, so "Rolling out" covers both senses of
 * not-yet: still being built, and built but living on a tab that has not opened.
 */
const LABEL: Record<GuideCapabilityStatus, string> = {
  available: 'Available',
  'rolling-out': 'Rolling out',
};

export default function StatusBadge({ status }: { status: GuideCapabilityStatus }) {
  const live = status === 'available';
  return (
    <span className={live ? `${styles.badge} ${styles.badgeLive}` : styles.badge}>
      {LABEL[status]}
    </span>
  );
}
