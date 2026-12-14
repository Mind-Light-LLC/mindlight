import { useEffect, useState } from 'react';
import { isAgentTaskFinished, type PhilAgentTask } from '@api';
import {
  CHANNEL_LABEL,
  STATUS_LABEL,
  clockTime,
  percentDone,
  stepRows,
  taskResultPath,
  timeLeftLabel,
  type StepRow,
} from './backgroundTaskModel';
import type { FollowPath } from './backgroundTaskSupport';
import styles from './backgroundTask.module.css';

export interface BackgroundTaskProgressProps {
  taskId: string;
  /** Title and planned step labels from the proposal; the row holds counts only. */
  title: string;
  labels: string[];
  estimatedMinutes: number | null;
  task: PhilAgentTask | null;
  onStop: () => Promise<string | null>;
  follow: FollowPath;
}

const TICK_MS = 30_000;

/** The clock, refreshed while the task runs so "time left" moves between progress writes. */
function useNow(active: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return undefined;
    const id = window.setInterval(() => setNow(new Date()), TICK_MS);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

function statusChipClass(status: PhilAgentTask['status']): string {
  if (status === 'running' || status === 'queued') return `${styles.chip} ${styles.chipRunning}`;
  if (status === 'done') return `${styles.chip} ${styles.chipDone}`;
  return `${styles.chip} ${styles.chipHalted}`;
}

const ICON_CLASS: Readonly<Record<StepRow['state'], string>> = {
  done: `${styles.icon} ${styles.iconDone}`,
  active: `${styles.icon} ${styles.iconActive}`,
  queued: styles.icon,
  stopped: `${styles.icon} ${styles.iconStopped}`,
};

const ICON_TEXT: Readonly<Record<StepRow['state'], string>> = {
  done: '✓',
  active: '',
  queued: '',
  stopped: '!',
};

function StepList({ rows }: { rows: StepRow[] }) {
  return (
    <ol className={styles.steps} aria-label="Steps">
      {rows.map((row, i) => (
        <li
          key={`${i}-${row.label}`}
          className={`${styles.step} ${row.state === 'queued' ? styles.stepQueued : ''} ${row.state === 'active' ? styles.stepActive : ''}`}
          data-step-state={row.state}
        >
          <span className={ICON_CLASS[row.state]} aria-hidden="true">
            {ICON_TEXT[row.state]}
          </span>
          <span className={styles.stepLabel}>{row.label}</span>
          {row.time ? (
            <span className={styles.stepTime}>
              {row.state === 'active' ? `since ${row.time}` : row.time}
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/**
 * The task after Start, read live from `phil_agent_tasks`: progress, steps, time left, who
 * hears when it ends, Stop while it runs and the result once it ends.
 */
export function BackgroundTaskProgress({
  taskId,
  title,
  labels,
  estimatedMinutes,
  task,
  onStop,
  follow,
}: BackgroundTaskProgressProps) {
  const finished = task ? isAgentTaskFinished(task.status) : false;
  const now = useNow(!finished);
  const [stopping, setStopping] = useState(false);
  const [stopError, setStopError] = useState<string | null>(null);

  const stop = async () => {
    setStopping(true);
    setStopError(null);
    const problem = await onStop();
    setStopping(false);
    if (problem) setStopError(problem);
  };

  if (!task) {
    return (
      <section
        className={`${styles.card} ${styles.cardLive}`}
        aria-label={`Background task: ${title}`}
        data-testid="phil-block-background-task"
        data-block-kind="background_task"
        data-state="starting"
        aria-busy="true"
      >
        <div className={styles.head}>
          <div>
            <span className={styles.kicker}>Background task</span>
            <p className={styles.title}>{title}</p>
          </div>
          <span className={`${styles.chip} ${styles.chipRunning}`}>Starting</span>
        </div>
        <p className={styles.sub}>Phil is setting this up. Progress shows here in a moment.</p>
      </section>
    );
  }

  const rows = stepRows(labels, task);
  const pct = percentDone(task, labels.length);
  const total = rows.length;
  const done = rows.filter((r) => r.state === 'done').length;
  const started = clockTime(task.startedAt);
  const left = timeLeftLabel(task, estimatedMinutes, now);
  const stopAsked = Boolean(task.stopRequestedAt);
  const live = task.status === 'running' || task.status === 'queued';

  return (
    <section
      className={`${styles.card} ${live ? styles.cardLive : ''}`}
      aria-label={`Background task: ${task.title}`}
      data-testid="phil-block-background-task"
      data-block-kind="background_task"
      data-state={task.status}
      data-task-id={taskId}
    >
      <div className={styles.head}>
        <div>
          <span className={styles.kicker}>Background task</span>
          <p className={styles.title}>{task.title}</p>
        </div>
        <span
          className={statusChipClass(task.status)}
          data-testid="phil-block-background-task-status"
        >
          {task.status === 'running' ? <span className={styles.pulse} aria-hidden="true" /> : null}
          {task.status === 'done' ? `✓ ${STATUS_LABEL.done}` : STATUS_LABEL[task.status]}
        </span>
      </div>

      <div>
        <div
          className={styles.track}
          role="progressbar"
          aria-label="Progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div
            className={`${styles.fill} ${task.status === 'done' ? styles.fillDone : ''}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className={styles.between}>
          <span>
            {task.status === 'done' ? `All ${total} steps done` : `${done} of ${total} steps`}
            {started ? ` · started ${started}` : ''}
          </span>
          <span data-testid="phil-block-background-task-left">
            {stopAsked && live ? 'Stopping after this step' : left}
          </span>
        </div>
      </div>

      {total ? <StepList rows={rows} /> : null}

      {finished && task.resultSummary ? <p className={styles.sub}>{task.resultSummary}</p> : null}
      {task.status === 'done' && task.needsReviewCount > 0 ? (
        <p className={styles.sub}>
          {`${task.needsReviewCount} ${task.needsReviewCount === 1 ? 'change waits' : 'changes wait'} for your review.`}
        </p>
      ) : null}

      <p className={styles.sub}>
        {`Alert: ${task.notifyChannels.map((c) => CHANNEL_LABEL[c]).join(', ')}`}
      </p>

      <div className={styles.actions}>
        {live && !stopAsked ? (
          <button
            type="button"
            className={styles.quiet}
            disabled={stopping}
            onClick={() => void stop()}
            data-testid="phil-block-background-task-stop"
          >
            {stopping ? 'Stopping...' : 'Stop'}
          </button>
        ) : null}
        {finished ? (
          <button
            type="button"
            className={task.status === 'done' ? styles.primary : styles.quiet}
            onClick={() => follow(taskResultPath(task.id))}
            data-testid="phil-block-background-task-open"
          >
            {task.status === 'done' ? 'View result' : 'Open task'}
          </button>
        ) : null}
      </div>
      {stopError ? (
        <p className={styles.error} role="alert">
          {stopError}
        </p>
      ) : null}
    </section>
  );
}
