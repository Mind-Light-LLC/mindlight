import { createPortal } from 'react-dom';
import type { PhilNotice } from '@api';
import { zIndex } from '@styles/tokens';
import {
  alertHeadline,
  deliveryLine,
  noticeLinkPath,
  openLabel,
  relativeTime,
} from './noticeModel';
import styles from './philNoticeAlert.module.css';

export interface PhilNoticeAlertCardProps {
  notice: PhilNotice;
  onOpen: (notice: PhilNotice) => void;
  onLater: () => void;
  /** Injected so tests can pin the relative time. */
  now?: () => Date;
}

/**
 * The in-app alert for a notice that arrived while the workspace is open:
 * "Phil finished a task", its title and body, which other channels carried
 * it, and Open / Later. It is not a dialog: it takes no focus and blocks
 * nothing, so it is a polite live region in the top right, portalled to the
 * body so the rail's own stacking context cannot clip it.
 */
export function PhilNoticeAlertCard({
  notice,
  onOpen,
  onLater,
  now = () => new Date(),
}: PhilNoticeAlertCardProps) {
  if (typeof document === 'undefined') return null;
  const delivered = deliveryLine(notice);
  const canOpen = noticeLinkPath(notice) !== null;
  return createPortal(
    <section
      className={styles.card}
      style={{ zIndex: zIndex.overlay }}
      role="status"
      aria-live="polite"
      aria-label={alertHeadline(notice)}
      data-testid="phil-notice-alert"
    >
      <div className={styles.top}>
        <span className={styles.orb} aria-hidden="true" />
        <span className={styles.label}>{alertHeadline(notice)}</span>
        <span className={styles.time}>{relativeTime(notice.createdAt, now())}</span>
      </div>
      <p className={styles.title}>{notice.title}</p>
      {notice.body ? <p className={styles.body}>{notice.body}</p> : null}
      {delivered ? <p className={styles.sub}>{delivered}</p> : null}
      <div className={styles.actions}>
        {canOpen ? (
          <button type="button" className={styles.primary} onClick={() => onOpen(notice)}>
            {openLabel(notice)}
          </button>
        ) : null}
        <button type="button" className={styles.later} onClick={onLater}>
          Later
        </button>
      </div>
    </section>,
    document.body,
  );
}
