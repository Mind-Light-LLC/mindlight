import React from 'react';
import type { PhilLiveActivity } from '../../hooks/philLiveActivity';
import type { PhilLiveToolStep } from '../../hooks/philLiveToolSteps';
import type { PhilTurnReceipt } from '../../runtime/philTurnReceipt';
import type { PhilTurnSignals } from './philTurnSignals';
import styles from './philTurnProgress.module.css';

export interface PhilTurnProgressProps {
  isStreaming: boolean;
  liveSteps?: PhilLiveToolStep[];
  liveActivity?: PhilLiveActivity;
  /** Retained for caller compatibility; internal step logs never render in chat. */
  thinkingLog?: PhilLiveToolStep[];
  turnReceipt?: PhilTurnReceipt | null;
  toolTrace?: unknown[];
  workflowTrace?: unknown;
  researchTrace?: unknown[];
  runLatencyMs?: number | null;
  signals?: PhilTurnSignals;
  outcome?: string | null;
}

/**
 * Pure typing bubble shown while Phil is actively streaming a turn.
 * Internal tool steps, elapsed timers, status lines ("Still working on it"),
 * and finished "Thought for Xs" folds are never rendered in chat.
 */
export function PhilTurnProgress({ isStreaming }: PhilTurnProgressProps) {
  if (!isStreaming) return null;

  return (
    <div className={styles.root} data-testid="phil-turn-progress">
      <div
        className={styles.typingBubble}
        data-testid="phil-typing-indicator"
        role="status"
        aria-label="Phil is typing"
      >
        <span className={styles.dot} aria-hidden="true" />
        <span className={styles.dot} aria-hidden="true" />
        <span className={styles.dot} aria-hidden="true" />
      </div>
    </div>
  );
}
