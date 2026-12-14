import React from 'react';
import styles from './MindLightScheduler.module.css';
import { buildGoogleCalendarUrl, downloadIcsInvite } from './icsInvite';
import { formatSlotInZone, type useCalendlySchedule } from './useCalendlySchedule';

const LOADING_STEPS = ['1. Choose a day', '2. Pick a time', '3. Your details'];

export interface SchedulerSecondaryStatesProps {
  sched: ReturnType<typeof useCalendlySchedule>;
  email: string;
  onClose?: () => void;
}

export const SchedulerSecondaryStates: React.FC<SchedulerSecondaryStatesProps> = ({
  sched,
  email,
  onClose,
}) => {
  if (sched.status === 'loading') {
    return (
      <div className={styles.grid} aria-busy="true" aria-label="Loading open times">
        {LOADING_STEPS.map((step) => (
          <div key={step} className={styles.col}>
            <span className={styles.stepLabel}>{step}</span>
            <div className={styles.skeletonPill} />
            <div className={styles.skeletonPill} />
          </div>
        ))}
      </div>
    );
  }

  if (sched.status === 'empty') {
    return (
      <div className={styles.statusPanel}>
        <h4 className={styles.title}>No open slots in {sched.rangeLabel}</h4>
        <p className={styles.subtitle}>
          Every slot in this 7-day window is booked. Jump ahead to the next week to pick an open
          time.
        </p>
        <div className={styles.rangeNav}>
          <button
            type="button"
            className={`${styles.glassBtn} ${styles.actionBtn}`}
            onClick={() => sched.stepWeek(7)}
          >
            Check next 7 days
          </button>
          {sched.windowOffsetDays > 0 && (
            <button
              type="button"
              className={`${styles.glassBtn} ${styles.actionBtn}`}
              onClick={() => sched.stepWeek(-7)}
            >
              Previous 7 days
            </button>
          )}
        </div>
      </div>
    );
  }

  if (sched.status === 'confirmed' && sched.receipt) {
    const receipt = sched.receipt;
    const formatted = formatSlotInZone(receipt.startTime, sched.timeZone);
    const googleCalUrl = buildGoogleCalendarUrl(receipt);
    const cleanEmail = email.trim();

    return (
      <div className={styles.statusPanel} role="status">
        <h4 className={styles.title}>Confirmed: {receipt.eventName}</h4>
        <p className={styles.subtitle}>
          {`${formatted.fullDateLabel} at ${formatted.timeLabel} (${sched.timeZoneShort}) · ${receipt.locationLabel}.`}
          {cleanEmail ? ` Confirmation sent for ${cleanEmail}.` : ''}
        </p>
        <div className={styles.rangeNav}>
          <a
            href={googleCalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.glassBtn} ${styles.actionBtn}`}
            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
          >
            Add to Google Calendar
          </a>
          <button
            type="button"
            className={`${styles.glassBtn} ${styles.actionBtn}`}
            onClick={() => downloadIcsInvite(receipt, cleanEmail)}
          >
            Download .ics invite
          </button>
          {receipt.rescheduleUrl && (
            <a
              href={receipt.rescheduleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.linkBtn}
            >
              Reschedule
            </a>
          )}
          {receipt.cancelUrl && (
            <a
              href={receipt.cancelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.linkBtn}
            >
              Cancel booking
            </a>
          )}
          {onClose && (
            <button
              type="button"
              className={`${styles.glassBtn} ${styles.actionBtn}`}
              onClick={onClose}
            >
              Done
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.statusPanel} role="alert">
      <h4 className={styles.title}>Could not load open meeting times</h4>
      <p className={styles.subtitle}>
        Please check your connection and try again, or email contact@mindlight.studio directly.
      </p>
      <div className={styles.rangeNav}>
        <button
          type="button"
          className={`${styles.glassBtn} ${styles.actionBtn}`}
          onClick={() => sched.retry()}
        >
          Try again
        </button>
        {onClose && (
          <button
            type="button"
            className={`${styles.glassBtn} ${styles.actionBtn}`}
            onClick={onClose}
          >
            Close
          </button>
        )}
      </div>
    </div>
  );
};
