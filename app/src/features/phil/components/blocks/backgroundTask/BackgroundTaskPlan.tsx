import { useState } from 'react';
import type { PhilV3BackgroundTaskBlock } from '@/types/philV3Envelope';
import {
  CHANNEL_LABEL,
  CHOICE_LABEL,
  NOTIFY_SETTINGS_PATH,
  OPTIONAL_CHANNELS,
  initialChoice,
  stepLabels,
  type OptionalChannel,
} from './backgroundTaskModel';
import type { FollowPath } from './backgroundTaskSupport';
import styles from './backgroundTask.module.css';

export interface BackgroundTaskPlanProps {
  block: PhilV3BackgroundTaskBlock;
  /** Text and email, only where the person turned them on in their notification settings. */
  offered: OptionalChannel[];
  prefsLoading: boolean;
  starting: boolean;
  error: string | null;
  onStart: (channels: OptionalChannel[]) => void;
  follow: FollowPath;
}

function minutesLabel(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '';
  if (minutes < 60) return `About ${Math.round(minutes)} min`;
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `About ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

/**
 * The proposal, before anything runs: what Phil will do, in steps, how long it should take, and
 * who hears when it ends. Rendering starts nothing. The Start click is the confirmation.
 */
export function BackgroundTaskPlan({
  block,
  offered,
  prefsLoading,
  starting,
  error,
  onStart,
  follow,
}: BackgroundTaskPlanProps) {
  // Phil's suggestion until the person touches a chip; the prefs read may land after mount.
  const [picked, setPicked] = useState<OptionalChannel[] | null>(null);
  const chosen = (picked ?? initialChoice(block.notifyChannels, offered)).filter((c) =>
    offered.includes(c),
  );
  const labels = stepLabels(block);
  const off = OPTIONAL_CHANNELS.filter((c) => !offered.includes(c));
  const meta = [
    minutesLabel(block.estimatedMinutes),
    labels.length ? `${labels.length} steps` : '',
  ].filter(Boolean);

  const toggle = (channel: OptionalChannel) =>
    setPicked(
      chosen.includes(channel) ? chosen.filter((c) => c !== channel) : [...chosen, channel],
    );

  return (
    <section
      className={styles.card}
      aria-label={`Background task: ${block.title}`}
      data-testid="phil-block-background-task"
      data-block-kind="background_task"
      data-state="proposed"
    >
      <div className={styles.head}>
        <div>
          <span className={styles.kicker}>Background task</span>
          <p className={styles.title}>{block.title}</p>
          {meta.length ? <p className={styles.sub}>{meta.join(' · ')}</p> : null}
        </div>
        <span className={styles.chip}>Not started</span>
      </div>

      {block.instructions ? <p className={styles.sub}>{block.instructions}</p> : null}

      {labels.length ? (
        <ol className={styles.steps} aria-label="Planned steps">
          {labels.map((label, i) => (
            <li key={`${i}-${label}`} className={`${styles.step} ${styles.stepQueued}`}>
              <span className={styles.icon} aria-hidden="true">
                {i + 1}
              </span>
              <span className={styles.stepLabel}>{label}</span>
            </li>
          ))}
        </ol>
      ) : null}

      <div className={styles.well} data-testid="phil-block-background-task-notify">
        <p className={styles.wellTitle}>Want an alert when it is done?</p>
        <div className={styles.chipRow}>
          <button type="button" className={styles.toggle} aria-pressed="true" disabled>
            {`✓ ${CHANNEL_LABEL.inbox}`}
          </button>
          {offered.map((channel) => {
            const on = chosen.includes(channel);
            return (
              <button
                key={channel}
                type="button"
                className={styles.toggle}
                aria-pressed={on}
                disabled={starting}
                onClick={() => toggle(channel)}
              >
                {on ? `✓ ${CHOICE_LABEL[channel]}` : CHOICE_LABEL[channel]}
              </button>
            );
          })}
        </div>
        {!prefsLoading && off.length ? (
          <p className={styles.sub}>
            {`${off.map((c) => CHOICE_LABEL[c]).join(' and ')} ${off.length === 1 ? 'is' : 'are'} off for you. `}
            <button
              type="button"
              className={styles.link}
              onClick={() => follow(NOTIFY_SETTINGS_PATH)}
            >
              Turn on in Settings
            </button>
          </p>
        ) : null}
        <p className={styles.sub}>Your Inbox always gets the notice.</p>
      </div>

      <p className={styles.sub}>
        Phil keeps working after you close this chat. Changes wait for your review.
      </p>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primary}
          disabled={starting}
          onClick={() => onStart(chosen)}
          data-testid="phil-block-background-task-start"
        >
          {starting ? 'Starting...' : 'Start'}
        </button>
      </div>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
