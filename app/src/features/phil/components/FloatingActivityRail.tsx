import { useState } from 'react';
import { ArrowLeft, Check, Home, Plus } from 'lucide-react';
import { isAgentTaskFinished, type PhilAgentTask } from '@api';
import { zIndex } from '@styles/tokens';
import { accentForTab } from '../shell/navigation';
import {
  useBackgroundActionRunner,
  type BackgroundActionJob,
} from '../hooks/useBackgroundActionRunner';
import {
  percentDone,
  taskResultPath,
  trayStatusLine,
} from './blocks/backgroundTask/backgroundTaskModel';
import { WithFollowPath } from './blocks/backgroundTask/backgroundTaskSupport';
import { useServerTaskTray } from './BackgroundTasksTray';
import styles from './floatingActivityRail.module.css';

export interface FloatingActivityItem {
  id: string;
  title: string;
  workspaceTab: string;
  workspaceLabel: string;
  detail: string;
  pct: number;
  actionLabel: string;
  immediateAction: boolean;
  done: boolean;
  onActivate: (follow: (path: string) => void) => void;
}

export interface FloatingActivityRailProps {
  activeTab: string;
  previousWorkspaceTab: string | null;
  setActiveTab: (tabId: string) => void;
  onNewChat: () => void;
}

const WORKSPACE_LABELS: Record<string, string> = {
  home: 'Home',
  grants: 'Grants',
  financials: 'Finance',
  donors: 'Donors',
  programs: 'Programs',
  volunteers: 'Volunteers',
  events: 'Events',
  campaigns: 'Campaigns',
  team: 'Team',
  board: 'Board',
};

export function labelForWorkspaceTab(tab: string): string {
  const root = tab.split(':')[0] || 'home';
  return WORKSPACE_LABELS[root] ?? root.charAt(0).toUpperCase() + root.slice(1);
}

/** Infer a root workspace tab from explicit column or task kind/title. Pure. */
export function resolveTaskWorkspaceTab(
  task: Pick<PhilAgentTask, 'workspaceTab' | 'kind' | 'title'>,
): string {
  if (task.workspaceTab?.trim()) return task.workspaceTab.split(':')[0];
  const hay = `${task.kind} ${task.title}`.toLowerCase();
  if (hay.includes('grant')) return 'grants';
  if (
    hay.includes('finance') ||
    hay.includes('qbo') ||
    hay.includes('expense') ||
    hay.includes('budget')
  ) {
    return 'financials';
  }
  if (hay.includes('donor') || hay.includes('gift') || hay.includes('pledge')) return 'donors';
  if (hay.includes('program') || hay.includes('mentor')) return 'programs';
  if (hay.includes('volunteer')) return 'volunteers';
  if (hay.includes('event')) return 'events';
  if (hay.includes('campaign')) return 'campaigns';
  return 'home';
}

function TaskRing({
  color,
  pct,
  done,
  size = 22,
}: {
  color: string;
  pct: number;
  done: boolean;
  size?: number;
}) {
  if (done) {
    return (
      <span
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          borderRadius: '999px',
          background: `color-mix(in srgb, ${color} 16%, transparent)`,
          color,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <Check size={Math.round(size * 0.56)} strokeWidth={2.5} />
      </span>
    );
  }
  const inner = Math.max(8, size - 6);
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: '999px',
        background: `conic-gradient(${color} ${pct}%, var(--ml-color-border-subtle) 0)`,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          width: inner,
          height: inner,
          borderRadius: '999px',
          background: 'var(--ml-color-surface-card)',
          display: 'block',
        }}
      />
    </span>
  );
}

function mapServerTask(
  task: PhilAgentTask,
  now: Date,
  dismiss: (id: string) => void,
): FloatingActivityItem {
  const workspaceTab = resolveTaskWorkspaceTab(task);
  const finished = isAgentTaskFinished(task.status);
  const needsApproval = task.needsReviewCount > 0;
  return {
    id: `server:${task.id}`,
    title: task.title,
    workspaceTab,
    workspaceLabel: labelForWorkspaceTab(workspaceTab),
    detail: needsApproval ? `${task.needsReviewCount} waiting approval` : trayStatusLine(task, now),
    pct: finished ? 100 : percentDone(task, 0),
    actionLabel: needsApproval ? 'Approve' : finished ? 'Open' : 'View',
    immediateAction: needsApproval || finished,
    done: finished || needsApproval,
    onActivate: (follow) => {
      if (finished) dismiss(task.id);
      follow(taskResultPath(task.id));
    },
  };
}

function mapInTabJob(
  job: BackgroundActionJob,
  setActiveTab: (tabId: string) => void,
): FloatingActivityItem {
  const workspaceTab = (job.targetTab || 'home').split(':')[0] || 'home';
  const done = job.status === 'completed';
  return {
    id: `local:${job.id}`,
    title: job.title,
    workspaceTab,
    workspaceLabel: labelForWorkspaceTab(workspaceTab),
    detail: job.stepLabel || (done ? 'Ready for review' : 'Running'),
    pct: done ? 100 : 45,
    actionLabel: done ? 'Review' : 'Open',
    immediateAction: done,
    done,
    onActivate: () => {
      setActiveTab(job.onStagedNavigateTab || job.targetTab || 'home');
    },
  };
}

/**
 * Floating vertical rail on the right margin of the workspace.
 * Keeps Home at top, offers Back to <previous workspace> and + New chat,
 * and fans active/long-running tasks out into a left-facing semicircle arc on hover
 * so the user can choose which activity to complete right in that moment.
 */
export function FloatingActivityRail({
  activeTab,
  previousWorkspaceTab,
  setActiveTab,
  onNewChat,
}: FloatingActivityRailProps) {
  const { jobs } = useBackgroundActionRunner();
  const tray = useServerTaskTray();
  const [fanOpen, setFanOpen] = useState(false);

  const now = new Date();
  const activities: FloatingActivityItem[] = [
    ...tray.rows.map((t) => mapServerTask(t, now, tray.dismiss)),
    ...jobs.map((j) => mapInTabJob(j, setActiveTab)),
  ].slice(0, 5);

  const rootTab = activeTab.split(':')[0] || 'home';
  const backTab =
    previousWorkspaceTab && previousWorkspaceTab.split(':')[0] !== rootTab
      ? previousWorkspaceTab.split(':')[0]
      : null;

  if (activities.length === 0 && !backTab) return null;

  const arcRadius = 136;
  const startDeg = activities.length <= 2 ? -32 : -62;
  const endDeg = activities.length <= 2 ? 32 : 62;

  return (
    <WithFollowPath>
      {(follow) => (
        <div
          className={styles.anchor}
          style={{ zIndex: zIndex.sticky }}
          data-testid="floating-activity-rail"
          onMouseEnter={() => {
            if (activities.length > 0) setFanOpen(true);
          }}
          onMouseLeave={() => setFanOpen(false)}
        >
          {fanOpen && activities.length > 0 ? (
            <div className={styles.fanOrigin} role="list" aria-label="Active activities">
              <svg
                width="176"
                height="320"
                viewBox="0 0 176 320"
                aria-hidden="true"
                className={styles.arcSvg}
              >
                <path
                  d="M 168 18 A 136 136 0 0 0 168 302"
                  fill="none"
                  stroke="rgba(24, 24, 20, 0.12)"
                  strokeWidth="1.5"
                  strokeDasharray="3 4"
                />
              </svg>

              {activities.map((item, idx) => {
                const ratio = activities.length === 1 ? 0.5 : idx / (activities.length - 1);
                const deg = startDeg + ratio * (endDeg - startDeg);
                const rad = (deg * Math.PI) / 180;
                const x = -Math.cos(rad) * arcRadius;
                const y = Math.sin(rad) * arcRadius;
                const color = accentForTab(item.workspaceTab);

                return (
                  <button
                    key={item.id}
                    type="button"
                    role="listitem"
                    className={styles.arcPill}
                    style={{ left: x, top: y }}
                    onClick={() => {
                      setFanOpen(false);
                      item.onActivate(follow);
                    }}
                  >
                    <span
                      className={styles.actionPill}
                      style={{
                        background: item.immediateAction ? color : 'var(--ml-color-bg-app)',
                        color: item.immediateAction ? '#ffffff' : 'var(--ml-color-text-primary)',
                        border: item.immediateAction
                          ? 'none'
                          : '1px solid var(--ml-color-border-subtle)',
                      }}
                    >
                      {item.actionLabel}
                    </span>
                    <span className={styles.arcText}>
                      <span className={styles.arcTitle} style={{ display: 'block' }}>
                        {item.title}
                      </span>
                      <span className={styles.arcSub} style={{ color, display: 'block' }}>
                        {item.workspaceLabel} · {item.detail}
                      </span>
                    </span>
                    <TaskRing color={color} pct={item.pct} done={item.done} size={24} />
                  </button>
                );
              })}
            </div>
          ) : null}

          <aside className={styles.rail} aria-label="Quick navigation and active tasks">
            <button
              type="button"
              className={`${styles.iconBtn} ${rootTab === 'home' ? styles.iconBtnActive : ''}`}
              title="Home"
              aria-label="Home"
              onClick={() => setActiveTab('home')}
            >
              <Home size={15} />
            </button>

            {backTab ? (
              <button
                type="button"
                className={styles.iconBtn}
                title={`Back to ${labelForWorkspaceTab(backTab)}`}
                aria-label={`Back to ${labelForWorkspaceTab(backTab)}`}
                style={{ color: accentForTab(backTab) }}
                onClick={() => setActiveTab(backTab)}
              >
                <ArrowLeft size={15} />
              </button>
            ) : null}

            <button
              type="button"
              className={styles.iconBtn}
              title="New Phil chat"
              aria-label="New Phil chat"
              onClick={onNewChat}
            >
              <Plus size={15} />
            </button>

            {activities.length > 0 ? (
              <>
                <div className={styles.divider} />
                <span
                  className={styles.countBadge}
                  aria-label={`${activities.length} active tasks`}
                >
                  {activities.length}
                </span>
                {activities.map((item) => {
                  const color = accentForTab(item.workspaceTab);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={styles.iconBtn}
                      title={`${item.title} (${item.workspaceLabel} · ${item.detail})`}
                      aria-label={item.title}
                      onClick={() => item.onActivate(follow)}
                    >
                      <TaskRing color={color} pct={item.pct} done={item.done} size={22} />
                    </button>
                  );
                })}
              </>
            ) : null}
          </aside>
        </div>
      )}
    </WithFollowPath>
  );
}

export default FloatingActivityRail;
