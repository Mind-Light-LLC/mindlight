import React, { useId, useRef, useState } from 'react';
import styles from './MindLightScheduler.module.css';
import type { SchedulerDayGroup } from './schedulerTypes';
import type { useCalendlySchedule } from './useCalendlySchedule';

export interface SchedulerDetailsFormProps {
  sched: ReturnType<typeof useCalendlySchedule>;
  activeDay: SchedulerDayGroup;
  name: string;
  onNameChange: (value: string) => void;
  email: string;
  onEmailChange: (value: string) => void;
  organization: string;
  onOrganizationChange: (value: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
  headingId?: string;
  onLiveAnnounce: (message: string) => void;
}

export const SchedulerDetailsForm: React.FC<SchedulerDetailsFormProps> = ({
  sched,
  activeDay,
  name,
  onNameChange,
  email,
  onEmailChange,
  organization,
  onOrganizationChange,
  notes,
  onNotesChange,
  headingId,
  onLiveAnnounce,
}) => {
  const uid = useId();
  const nameId = `${uid}-name`;
  const nameErrId = `${uid}-name-err`;
  const emailId = `${uid}-email`;
  const emailErrId = `${uid}-email-err`;
  const orgId = `${uid}-organization`;
  const notesId = `${uid}-notes`;

  const [nameInvalid, setNameInvalid] = useState(false);
  const [emailInvalid, setEmailInvalid] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);

  const syncFieldValidity = (
    input: HTMLInputElement | null,
    setInvalid: (v: boolean) => void,
    announceMessage: string,
  ) => {
    if (!input) return true;
    const valid = input.validity.valid && input.value.trim().length > 0;
    setInvalid(!valid);
    onLiveAnnounce(!valid ? announceMessage : '');
    return valid;
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sched.submitting || !sched.selectedSlot) return;

    const nameOk = syncFieldValidity(
      nameInputRef.current,
      setNameInvalid,
      'Your name: Please enter your full name.',
    );
    const emailOk = syncFieldValidity(
      emailInputRef.current,
      setEmailInvalid,
      'Work email: Enter an email address in the format you@organization.org.',
    );

    if (!nameOk) {
      nameInputRef.current?.focus();
      return;
    }
    if (!emailOk) {
      emailInputRef.current?.focus();
      return;
    }

    void sched.bookSelectedSlot({
      name: name.trim(),
      email: email.trim(),
      organization: organization.trim() || undefined,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div className={styles.col}>
      <div className={styles.colHead}>
        <span className={styles.stepLabel}>3. Your details</span>
      </div>

      <form
        className={styles.form}
        method="post"
        noValidate
        aria-labelledby={headingId}
        onSubmit={handleSubmit}
      >
        <div className={styles.field}>
          <label htmlFor={nameId} className={styles.label}>
            Your name <span aria-hidden="true">*</span>
          </label>
          <input
            ref={nameInputRef}
            id={nameId}
            name="name"
            type="text"
            required
            maxLength={120}
            autoComplete="name"
            enterKeyHint="next"
            placeholder="Jordan Rivera"
            value={name}
            aria-invalid={nameInvalid ? 'true' : 'false'}
            aria-describedby={nameInvalid ? nameErrId : undefined}
            className={`${styles.input} ${nameInvalid ? styles.userInvalidFallback : ''}`}
            onChange={(ev) => {
              onNameChange(ev.target.value);
              if (nameInvalid && ev.target.value.trim().length > 0) {
                setNameInvalid(false);
                onLiveAnnounce('');
              }
            }}
            onBlur={(ev) => {
              if (ev.target.value.length > 0 || nameInvalid) {
                syncFieldValidity(
                  ev.currentTarget,
                  setNameInvalid,
                  'Your name: Please enter your full name.',
                );
              }
            }}
          />
          <div id={nameErrId} className={styles.fieldError}>
            <span role="img" aria-label="Error">
              !
            </span>{' '}
            Please enter your full name.
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor={emailId} className={styles.label}>
            Work email <span aria-hidden="true">*</span>
          </label>
          <input
            ref={emailInputRef}
            id={emailId}
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="next"
            placeholder="you@organization.org"
            value={email}
            aria-invalid={emailInvalid ? 'true' : 'false'}
            aria-describedby={emailInvalid ? emailErrId : undefined}
            className={`${styles.input} ${emailInvalid ? styles.userInvalidFallback : ''}`}
            onChange={(ev) => {
              onEmailChange(ev.target.value);
              if (emailInvalid && ev.target.validity.valid && ev.target.value.trim()) {
                setEmailInvalid(false);
                onLiveAnnounce('');
              }
            }}
            onBlur={(ev) => {
              if (ev.target.value.length > 0 || emailInvalid) {
                syncFieldValidity(
                  ev.currentTarget,
                  setEmailInvalid,
                  'Work email: Enter an email address in the format you@organization.org.',
                );
              }
            }}
          />
          <div id={emailErrId} className={styles.fieldError}>
            <span role="img" aria-label="Error">
              !
            </span>{' '}
            Enter an email address in the format you@organization.org.
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor={orgId} className={styles.label}>
            Organization
          </label>
          <input
            id={orgId}
            name="organization"
            type="text"
            maxLength={160}
            autoComplete="organization"
            enterKeyHint="next"
            placeholder="Bay Area Community Foundation"
            value={organization}
            className={styles.input}
            onChange={(ev) => onOrganizationChange(ev.target.value)}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor={notesId} className={styles.label}>
            Notes
          </label>
          <input
            id={notesId}
            name="notes"
            type="text"
            maxLength={500}
            enterKeyHint="done"
            placeholder="Grants, donor records, or questions"
            value={notes}
            className={styles.input}
            onChange={(ev) => onNotesChange(ev.target.value)}
          />
        </div>

        {sched.submitError && (
          <p className={styles.submitError} role="status">
            {sched.submitError}
          </p>
        )}

        <button type="submit" className={styles.glassCta} disabled={sched.submitting}>
          {sched.submitting
            ? 'Confirming your time...'
            : sched.selectedSlot
              ? `Confirm · ${activeDay.monthDayLabel} at ${sched.selectedSlot.timeLabel}`
              : 'Confirm time'}
        </button>
      </form>
    </div>
  );
};
