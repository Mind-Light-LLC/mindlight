import { Activity } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { LOOP_HEARTBEAT_LIMIT, loopHeartbeatApi, type LoopHeartbeatResult } from '@api';
import { SurfaceState } from '@components/ui/SurfaceState';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { CardHead } from './PhilPageCards';
import { formatWhen } from './philPageModel';
import {
  buildLoopHealth,
  formatAge,
  formatSeconds,
  type LoopSpeed,
  type LoopStepResult,
  type LoopStepView,
} from './philLoopHealth';
import styles from './philPage.module.css';

export type LoopHealthState =
  { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; result: LoopHeartbeatResult };

const CHIP: Record<LoopStepResult, { label: string; tone: string }> = {
  pass: { label: 'Passed', tone: 'done' },
  fail: { label: 'Failed', tone: 'fail' },
  not_built: { label: 'Not built yet', tone: 'off' },
  unknown: { label: 'Not checked', tone: 'wait' },
};

function countsLine(counts: Record<LoopStepResult, number>): string {
  const parts = [`${counts.pass} passed`, `${counts.fail} failed`];
  if (counts.not_built) parts.push(`${counts.not_built} not built yet`);
  if (counts.unknown) parts.push(`${counts.unknown} not checked`);
  return `${parts.join(', ')}.`;
}

function speedLine(speed: LoopSpeed | null): string {
  if (!speed) return 'First text: no browser journey has run yet.';
  const part = (label: string, ms: number | null) =>
    `${label} ${formatSeconds(ms) ?? 'not measured'}`;
  return [
    part('First text in', speed.firstTextMs),
    part('typing bubble in', speed.typingMs),
    part('full answer in', speed.fullMs),
  ].join(' · ');
}

function capLine({ rows, total }: LoopHeartbeatResult): string | null {
  if (total !== null && total > rows.length) {
    return `Built from the newest ${rows.length} of ${total} results.`;
  }
  if (total === null && rows.length >= LOOP_HEARTBEAT_LIMIT) {
    return `Built from the newest ${rows.length} results; the total did not load.`;
  }
  return null;
}

function stepMeta(step: LoopStepView, now: Date): string {
  return [
    formatWhen(step.at, now),
    formatSeconds(step.latencyMs),
    step.reason,
    step.stale ? `over 2 hours old (${formatAge(step.at, now)})` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Pass, fail or not built for every step of the hourly loop proof, newest run per step. */
export function PhilLoopHealthCard({
  state,
  now,
  onRetry,
}: {
  state: LoopHealthState;
  now: Date;
  onRetry: () => void;
}) {
  const view = state.kind === 'ready' ? buildLoopHealth(state.result.rows, now) : null;
  const cap = state.kind === 'ready' ? capLine(state.result) : null;
  return (
    <section
      className={styles.card}
      aria-labelledby="phil-page-loop-health"
      data-testid="phil-loop-health"
    >
      <CardHead
        id="phil-page-loop-health"
        icon={Activity}
        title="Loop health"
        aside="Mind Light only"
      />
      {state.kind === 'loading' ? (
        <SurfaceState state="loading" shape="rows" lines={3} label="Loading the loop results" />
      ) : state.kind === 'error' ? (
        <SurfaceState
          state="error"
          surface="light"
          message="The loop results did not load."
          retry={onRetry}
        />
      ) : !view || view.kind === 'empty' ? (
        <p className={styles.note}>
          No runs yet. When the hourly loop check writes its first results, they show here.
        </p>
      ) : (
        <>
          <p className={styles.loopSummary} data-testid="phil-loop-summary">
            {view.stale ? (
              <b>
                Stale: the last run was {formatAge(view.lastRunAt, now)} (
                {formatWhen(view.lastRunAt, now)}). Nothing has run in the last 2 hours.
              </b>
            ) : (
              <b>
                Last run {formatWhen(view.lastRunAt, now)}, {formatAge(view.lastRunAt, now)}.
              </b>
            )}{' '}
            {countsLine(view.counts)}
          </p>
          <p className={styles.note} data-testid="phil-loop-speed">
            {speedLine(view.speed)}
          </p>
          {view.groups.map((group) => (
            <div key={group.key} className={styles.loopGroup}>
              <h3>
                {group.title}
                <small>
                  {' '}
                  last run {formatWhen(group.lastRunAt, now)}
                  {group.stale ? ', over 2 hours ago' : ''}
                </small>
              </h3>
              <ul className={styles.list}>
                {group.steps.map((step) => (
                  <li key={step.probe} className={styles.item}>
                    <span className={styles.itemText}>
                      <b>{step.label}</b>
                      <small>{stepMeta(step, now)}</small>
                    </span>
                    <span className={styles.chip} data-tone={CHIP[step.result].tone}>
                      {CHIP[step.result].label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {cap ? <p className={styles.note}>{cap}</p> : null}
        </>
      )}
    </section>
  );
}

function LoopHealthQuery({ now }: { now: Date }) {
  const query = useQuery({
    queryKey: ['phil-loop-health'],
    queryFn: () => loopHeartbeatApi.listRecent(),
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });
  const state: LoopHealthState = query.isPending
    ? { kind: 'loading' }
    : query.isError
      ? { kind: 'error' }
      : { kind: 'ready', result: query.data };
  return <PhilLoopHealthCard state={state} now={now} onRetry={() => void query.refetch()} />;
}

/**
 * Mind Light staff only: the rows are readable only by platform admins (RLS
 * prod_truth_heartbeat_platform_admin_read_loop), so nobody else is shown a card
 * that would always read empty.
 */
export function PhilLoopHealthSection({ now }: { now: Date }) {
  const { isPlatformAdmin } = useWorkspace() as { isPlatformAdmin?: boolean };
  return isPlatformAdmin ? <LoopHealthQuery now={now} /> : null;
}
