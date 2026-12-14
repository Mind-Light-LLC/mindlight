import React from 'react';
import styles from './philStepRows.module.css';

/**
 * The faint one-line progress note under a step row (Phil 3.5 frame F3): what
 * Phil says between steps, in his own words, trimmed to one line of thought.
 *
 * This is the slot for the future `model_update` stream frame on the Events
 * board. No frame fills `PhilLiveToolStep.progressNote` yet, so today this
 * always receives `undefined` and renders nothing. It is never synthesized on
 * the client: an empty or missing note renders nothing at all.
 */
export function PhilStepProgressNote({ note }: { note?: string }) {
  const text = typeof note === 'string' ? note.trim() : '';
  if (!text) return null;
  return (
    <p className={styles.note} data-testid="phil-step-progress-note">
      {text}
    </p>
  );
}
