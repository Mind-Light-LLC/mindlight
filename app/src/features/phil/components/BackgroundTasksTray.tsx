import { useCallback, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { isAgentTaskFinished, type PhilAgentTask } from '@api';
import { useWorkspaceDataOptional } from '@contexts/WorkspaceDataContext';
import { useOrgFeatureFlag } from '@features/feature-flags';
import { zIndex } from '@styles/tokens';
import { useAgentTasks } from '../hooks/useAgentTasks';
import { useBackgroundActionRunner } from '../hooks/useBackgroundActionRunner';
import {
  percentDone,
  taskResultPath,
  trayStatusLine,
} from './blocks/backgroundTask/backgroundTaskModel';
import { WithFollowPath } from './blocks/backgroundTask/backgroundTaskSupport';
import styles from './blocks/backgroundTask/backgroundTask.module.css';

/**
 * Server background tasks in the running tray, next to the in-tab runs. These are rows in
 * `phil_agent_tasks`, so they survive a reload and a closed chat: the tray shows every task still
 * running, and each finished one until the person opens or dismisses it (or a day passes).
 *
 * Dark behind the org's `agent_tasks` flag: off, the tray has no rows and reads nothing.
 */

const DISMISSED_KEY = 'ml-agent-task-tray-dismissed';
const DISMISSED_MAX = 100;
const FINISHED_SHOWN_MS = 24 * 60 * 60 * 1000;
export const TRAY_ROWS_MAX = 3;

function readDismissed(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(DISMISSED_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeDismissed(ids: string[]) {
  try {
    window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(ids.slice(-DISMISSED_MAX)));
  } catch {
    // Blocked storage: the row comes back on reload, which is the safe side.
  }
}

/** Which tasks the tray shows, newest first. Pure, for the tests. */
export function trayTasks(tasks: PhilAgentTask[], dismissed: readonly string[], now: Date) {
  return tasks.filter((task) => {
    if (!isAgentTaskFinished(task.status)) return true;
    if (dismissed.includes(task.id)) return false;
    const ended = new Date(task.finishedAt ?? task.updatedAt).getTime();
    return Number.isNaN(ended) || now.getTime() - ended < FINISHED_SHOWN_MS;
  });
}

export interface ServerTaskTray {
  rows: PhilAgentTask[];
  dismiss: (taskId: string) => void;
}

export function useServerTaskTray(): ServerTaskTray {
  const workspace = useWorkspaceDataOptional();
  const nonprofitId = typeof workspace?.nonprofit?.id === 'string' ? workspace.nonprofit.id : '';
  const enabled = useOrgFeatureFlag('agent_tasks', nonprofitId || null);
  const { tasks } = useAgentTasks(nonprofitId, enabled && Boolean(nonprofitId));
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const dismiss = useCallback((taskId: string) => {
    setDismissed((prev) => {
      const next = [...prev.filter((id) => id !== taskId), taskId];
      writeDismissed(next);
      return next;
    });
  }, []);
  return { rows: trayTasks(tasks, dismissed, new Date()), dismiss };
}

function TrayIcon({ task }: { task: PhilAgentTask }) {
  if (task.status === 'done') {
    return (
      <span className={`${styles.icon} ${styles.iconDone}`} aria-hidden="true">
        ✓
      </span>
    );
  }
  if (task.status === 'failed' || task.status === 'stopped') {
    return (
      <span className={`${styles.icon} ${styles.iconStopped}`} aria-hidden="true">
        !
      </span>
    );
  }
  return (
    <span
      className={styles.ring}
      aria-hidden="true"
      style={{ ['--task-pct' as string]: String(percentDone(task, 0)) }}
    />
  );
}

export function BackgroundTasksTray({ tray }: { tray: ServerTaskTray }) {
  if (tray.rows.length === 0) return null;
  const shown = tray.rows.slice(0, TRAY_ROWS_MAX);
  const more = tray.rows.length - shown.length;
  const now = new Date();
  return (
    <WithFollowPath>
      {(follow) => (
        <div
          className={styles.tray}
          role="list"
          aria-label="Background tasks"
          data-testid="background-tasks-tray"
        >
          {shown.map((task) => {
            const finished = isAgentTaskFinished(task.status);
            const open = () => {
              if (finished) tray.dismiss(task.id);
              follow(taskResultPath(task.id));
            };
            return (
              <div
                key={task.id}
                role="listitem"
                className={styles.trayRow}
                data-task-status={task.status}
              >
                <TrayIcon task={task} />
                <span className={styles.trayText}>
                  <span className={styles.trayTitle} title={task.title}>
                    {task.title}
                  </span>
                  <span className={styles.sub}>{trayStatusLine(task, now)}</span>
                </span>
                <button
                  type="button"
                  className={finished ? styles.primary : styles.quiet}
                  onClick={open}
                >
                  {finished ? 'Open task' : 'View'}
                </button>
                {finished ? (
                  <button
                    type="button"
                    className={styles.link}
                    aria-label={`Dismiss ${task.title}`}
                    onClick={() => tray.dismiss(task.id)}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            );
          })}
          {more > 0 ? (
            <span className={styles.sub}>{`${more} more running or finished`}</span>
          ) : null}
        </div>
      )}
    </WithFollowPath>
  );
}

/**
 * The bottom-right anchor of the running tray: server tasks above the status of runs started
 * in this tab (`inTab`). Either alone is enough to show it.
 */
export function BackgroundStatusStack({ inTab }: { inTab: ReactNode }) {
  const { jobs } = useBackgroundActionRunner();
  const tray = useServerTaskTray();
  if (jobs.length === 0 && tray.rows.length === 0) return null;
  return (
    <div
      className={styles.anchor}
      style={{ zIndex: zIndex.sticky }}
      data-testid="background-status-anchor"
    >
      {tray.rows.length > 0 ? (
        <div className={styles.trayCard}>
          <BackgroundTasksTray tray={tray} />
        </div>
      ) : null}
      {inTab}
    </div>
  );
}
