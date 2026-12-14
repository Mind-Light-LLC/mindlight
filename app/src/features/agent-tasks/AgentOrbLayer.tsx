import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import styles from './agentOrbs.module.css';
import { AgentOrb } from './AgentOrb';
import { isOrbFresh } from './agentTaskLedger';
import { useAgentTaskLedger } from './useAgentTaskLedger';
import {
  AGENT_TASKS_HEADING_ID,
  agentTaskRowDomId,
  workspaceLabelForTab,
  type AgentTaskRecord,
} from './types';

/**
 * Homepage-only ambient strip: one orb per running agent task, driven solely
 * by real ledger records (no demo or placeholder path exists). An orb enters
 * when a task starts, keeps bouncing while it runs, and resolves on the real
 * status change: done lingers briefly with a check, failed persists with a
 * red ring until clicked so failures get seen. Clicking any orb reveals the
 * task in the Tasks surface. Renders nothing when no task is active.
 */

interface ResolvingOrb {
  record: AgentTaskRecord;
  phase: 'done' | 'failed';
}

const DONE_LINGER_MS = 4000;
const MAX_VISIBLE_ORBS = 8;
const REDUCED_MOTION_BADGE_THRESHOLD = 5;

export interface AgentOrbLayerProps {
  nonprofitId: string;
  /** Override the default DOM reveal; receives the task id ('' = the surface itself). */
  onReveal?: (taskId: string) => void;
  /** When true, floats the orb dock persistently in the bottom-right corner. */
  corner?: boolean;
}

function upsertResolving(
  list: ResolvingOrb[],
  record: AgentTaskRecord,
  phase: 'done' | 'failed',
): ResolvingOrb[] {
  if (list.some((orb) => orb.record.id === record.id)) {
    return list.map((orb) => (orb.record.id === record.id ? { record, phase } : orb));
  }
  return [...list, { record, phase }];
}

export function AgentOrbLayer({
  nonprofitId,
  onReveal,
  corner,
}: AgentOrbLayerProps): JSX.Element | null {
  const reducedMotion = useReducedMotion() ?? false;
  const { records, running: allRunning } = useAgentTaskLedger(nonprofitId, false);
  // Ambient scope: only work with a live worker behind it earns an orb. Stale
  // running rows (see ORB_FRESHNESS_WINDOW_MS) stay in the Tasks ledger only.
  const running = useMemo(() => {
    const nowMs = Date.now();
    return allRunning.filter((record) => isOrbFresh(record, nowMs));
  }, [allRunning]);
  const [resolving, setResolving] = useState<ResolvingOrb[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const prevRunningRef = useRef<Map<string, AgentTaskRecord>>(new Map());
  const timersRef = useRef<number[]>([]);

  useEffect(
    () => () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
    },
    [],
  );

  useEffect(() => {
    const runningNow = new Map(running.map((record) => [record.id, record]));
    const prev = prevRunningRef.current;
    const messages: string[] = [];

    for (const record of running) {
      if (!prev.has(record.id)) {
        messages.push(
          `${workspaceLabelForTab(record.workspaceTabId)} task started: ${record.title}.`,
        );
      }
    }

    for (const id of prev.keys()) {
      if (runningNow.has(id)) continue;
      const current = records.find((record) => record.id === id);
      if (!current) continue;
      if (current.status === 'done') {
        messages.push(`${current.title} finished.`);
        setResolving((prevResolving) => upsertResolving(prevResolving, current, 'done'));
        const timer = window.setTimeout(() => {
          setResolving((prevResolving) =>
            prevResolving.filter((orb) => orb.record.id !== current.id),
          );
        }, DONE_LINGER_MS);
        timersRef.current.push(timer);
      } else if (current.status === 'failed') {
        messages.push(`${current.title} failed.`);
        setResolving((prevResolving) => upsertResolving(prevResolving, current, 'failed'));
      }
    }

    prevRunningRef.current = runningNow;
    if (messages.length > 0) setAnnouncement(messages.join(' '));
  }, [records, running]);

  const reveal = useCallback(
    (taskId: string) => {
      // A clicked failed orb is acknowledged: dismiss it, then reveal the row.
      setResolving((prevResolving) =>
        prevResolving.filter((orb) => !(orb.record.id === taskId && orb.phase === 'failed')),
      );
      if (onReveal) {
        onReveal(taskId);
        return;
      }
      const el = document.getElementById(
        taskId ? agentTaskRowDomId(taskId) : AGENT_TASKS_HEADING_ID,
      );
      if (el) {
        el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        el.focus?.();
      }
    },
    [onReveal],
  );

  const resolvingIds = new Set(resolving.map((orb) => orb.record.id));
  const orbs = [
    ...running
      .filter((record) => !resolvingIds.has(record.id))
      .map((record) => ({ record, phase: 'running' as const })),
    ...resolving.map((orb) => ({ record: orb.record, phase: orb.phase })),
  ];

  if (orbs.length === 0) return null;

  const liveRegion = (
    <div className={styles.srOnly} role="status" aria-live="polite">
      {announcement}
    </div>
  );

  const layerClasses = [styles.layer, corner ? styles.cornerFloating : '']
    .filter(Boolean)
    .join(' ');

  if (reducedMotion && orbs.length > REDUCED_MOTION_BADGE_THRESHOLD) {
    return (
      <div
        className={layerClasses}
        aria-label="Active agents"
        data-testid="agent-orb-layer"
        data-corner={corner ? 'true' : undefined}
      >
        {liveRegion}
        <button type="button" className={styles.badge} onClick={() => reveal('')}>
          {running.length} {running.length === 1 ? 'task' : 'tasks'} running
        </button>
      </div>
    );
  }

  const visible = orbs.slice(0, MAX_VISIBLE_ORBS);
  const overflow = orbs.length - visible.length;

  return (
    <div
      className={layerClasses}
      aria-label="Active agents"
      data-testid="agent-orb-layer"
      data-corner={corner ? 'true' : undefined}
    >
      {liveRegion}
      {!corner ? (
        <span
          data-testid="active-agents-label"
          style={{ fontSize: '0.75rem', fontWeight: 600, marginRight: '0.25rem' }}
        >
          Active agents:
        </span>
      ) : null}
      {visible.map(({ record, phase }) => (
        <AgentOrb
          key={record.id}
          taskId={record.id}
          title={record.title}
          workspaceTabId={record.workspaceTabId}
          phase={phase}
          reducedMotion={reducedMotion}
          onActivate={reveal}
          createdAt={record.createdAt}
          currentStep={record.currentStep}
          kineticEmotion={record.kineticEmotion}
        />
      ))}
      {overflow > 0 ? (
        <button
          type="button"
          className={styles.badge}
          aria-label={`${overflow} more agent ${overflow === 1 ? 'task' : 'tasks'}. Open in Tasks.`}
          onClick={() => reveal('')}
        >
          +{overflow}
        </button>
      ) : null}
    </div>
  );
}
