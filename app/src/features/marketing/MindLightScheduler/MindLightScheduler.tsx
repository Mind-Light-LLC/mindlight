import React, { useEffect, useId, useState } from 'react';
import styles from './MindLightScheduler.module.css';
import { SchedulerDetailsForm } from './SchedulerDetailsForm';
import { SchedulerPickerColumns } from './SchedulerPickerColumns';
import { SchedulerSecondaryStates } from './SchedulerStates';
import type { MindLightSchedulerProps, SchedulerTone } from './schedulerTypes';
import { useCalendlySchedule } from './useCalendlySchedule';

function resolveEffectiveNight(tone: SchedulerTone): boolean {
  if (tone === 'night') return true;
  if (tone === 'light') return false;
  if (typeof document === 'undefined') return true;
  return document.documentElement.dataset.mlScene === 'evening';
}

export const MindLightScheduler: React.FC<MindLightSchedulerProps> = ({
  calendlyUrl,
  title = 'Choose a time to meet',
  subtitle = 'Select a day and time right here. Calendar invite and video link arrive immediately.',
  badgeLabel = '30 min · Video call',
  tone = 'auto',
  onClose,
  closeLabel = 'Close scheduler',
  hideHeader = false,
  defaultName = '',
  defaultEmail = '',
  defaultOrganization = '',
  ariaLabel = 'Mind Light scheduling',
  className,
}) => {
  const uid = useId();
  const headingId = `${uid}-heading`;

  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [organization, setOrganization] = useState(defaultOrganization);
  const [notes, setNotes] = useState('');
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  useEffect(() => {
    if (defaultName && !name) setName(defaultName);
  }, [defaultName, name]);

  useEffect(() => {
    if (defaultEmail && !email) setEmail(defaultEmail);
  }, [defaultEmail, email]);

  useEffect(() => {
    if (defaultOrganization && !organization) setOrganization(defaultOrganization);
  }, [defaultOrganization, organization]);

  const isNight = resolveEffectiveNight(tone);
  const sched = useCalendlySchedule(calendlyUrl);

  const resolvedBadge = sched.eventSummary
    ? `${sched.eventSummary.durationMinutes} min · ${sched.eventSummary.locationLabel}`
    : badgeLabel;

  const containerClasses = [
    styles.shell,
    !isNight ? styles.toneLight : '',
    hideHeader ? styles.embedBare : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section className={containerClasses} aria-label={ariaLabel}>
      <div className={styles.visuallyHidden} aria-live="polite">
        {liveAnnouncement}
      </div>

      {!hideHeader && (
        <div className={styles.header}>
          <div className={styles.headerMeta}>
            <div className={styles.rangeNav}>
              <h3 id={headingId} className={styles.title}>
                {title}
              </h3>
              <span className={styles.badge}>{resolvedBadge}</span>
            </div>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>

          <div className={styles.rangeNav}>
            <span className={styles.tzTag}>{sched.timeZoneShort}</span>
            {onClose && (
              <button
                type="button"
                className={`${styles.glassBtn} ${styles.closePill}`}
                onClick={onClose}
              >
                {closeLabel}
              </button>
            )}
          </div>
        </div>
      )}

      {sched.status === 'ready' && sched.activeDay ? (
        <div className={styles.grid}>
          <SchedulerPickerColumns sched={sched} />

          <SchedulerDetailsForm
            sched={sched}
            activeDay={sched.activeDay}
            name={name}
            onNameChange={setName}
            email={email}
            onEmailChange={setEmail}
            organization={organization}
            onOrganizationChange={setOrganization}
            notes={notes}
            onNotesChange={setNotes}
            headingId={!hideHeader ? headingId : undefined}
            onLiveAnnounce={setLiveAnnouncement}
          />
        </div>
      ) : (
        <SchedulerSecondaryStates sched={sched} email={email} onClose={onClose} />
      )}
    </section>
  );
};
