import type { ReactNode } from 'react';
import { Clock, Inbox, type LucideIcon } from 'lucide-react';
import { SurfaceState } from '@components/ui/SurfaceState';
import { workspaceLabelForTab, type AgentTaskRecord } from '@features/agent-tasks';
import {
  cancellableJobIdOf,
  formatStarted,
  formatWhen,
  type LedgerState,
  type WorkingRow,
} from './philPageModel';
import styles from './philPage.module.css';

const DOMAIN_APPROVAL_TABS = new Set([
  'grants',
  'donors',
  'financials',
  'programs',
  'team',
  'campaigns',
  'events',
  'verification',
]);

/**
 * Fallback approval ledger on Home (`What Phil ran`) when a pending item is
 * general to Phil rather than scoped to a domain workspace (D-2026-12-09b).
 */
export const REVIEW_TAB_ID = 'home:phil';

/** Routes each pending approval row to its domain workspace, or `home:phil` when general. */
export function reviewTabForRecord(record: Pick<AgentTaskRecord, 'workspaceTabId'>): string {
  const root = record.workspaceTabId.trim().split(':')[0] ?? '';
  return DOMAIN_APPROVAL_TABS.has(root) ? root : REVIEW_TAB_ID;
}

const PREVIEW = 4;

export function CardHead(props: {
  id: string;
  icon: LucideIcon;
  title: string;
  count?: number;
  aside?: ReactNode;
}) {
  const { id, icon: Icon, title, count, aside } = props;
  return (
    <div className={styles.cardHead}>
      <span className={styles.plate} aria-hidden="true">
        <Icon size={15} />
      </span>
      <h2 id={id}>{title}</h2>
      {count !== undefined && count > 0 ? <span className={styles.count}>{count}</span> : null}
      {aside ? <span className={styles.aside}>{aside}</span> : null}
    </div>
  );
}

function waitingMeta(record: AgentTaskRecord, now: Date): string {
  const who = record.proposer
    ? `Proposed by ${record.proposer.keyName ?? 'an outside agent'}`
    : 'Drafted by Phil';
  return `${who} · ${workspaceLabelForTab(record.workspaceTabId)} · ${formatWhen(record.createdAt, now)}`;
}

export interface NeedsYouCardProps {
  state: LedgerState;
  waiting: readonly AgentTaskRecord[];
  now: Date;
  onReview: (record: AgentTaskRecord) => void;
  onRetry: () => void;
}

/** The primary: approvals that wait, newest first, each a door to where it is decided. */
export function NeedsYouCard({ state, waiting, now, onReview, onRetry }: NeedsYouCardProps) {
  const shown = waiting.slice(0, PREVIEW);
  const rest = waiting.length - shown.length;
  return (
    <section
      className={styles.card}
      aria-labelledby="phil-page-needs-you"
      data-testid="phil-needs-you"
    >
      <CardHead
        id="phil-page-needs-you"
        icon={Inbox}
        title="Needs you"
        count={state.kind === 'ready' ? waiting.length : undefined}
      />
      {state.kind === 'loading' ? (
        <SurfaceState
          state="loading"
          shape="rows"
          lines={2}
          label="Loading what waits on a decision"
        />
      ) : state.kind === 'error' ? (
        <SurfaceState
          state="error"
          surface="light"
          message="The approvals waiting in this workspace did not load."
          retry={onRetry}
        />
      ) : shown.length === 0 ? (
        <p className={styles.note}>
          Nothing waits on a decision. When Phil drafts something a person has to approve, it lands
          here.
        </p>
      ) : (
        <>
          <ul className={styles.list}>
            {shown.map((record, index) => (
              <li key={record.id} className={styles.item}>
                <span className={styles.itemText}>
                  <b>{record.title}</b>
                  <small>{waitingMeta(record, now)}</small>
                </span>
                <button
                  type="button"
                  className={index === 0 ? `${styles.btn} ${styles.btnGold}` : styles.btn}
                  onClick={() => onReview(record)}
                >
                  Review
                </button>
              </li>
            ))}
          </ul>
          <p className={styles.note}>
            {rest > 0 ? `${rest} more waiting. ` : ''}Each one stays here until a person approves or
            declines it.
          </p>
        </>
      )}
    </section>
  );
}

function stepLabel(row: WorkingRow): string | null {
  if (row.queued) return 'Queued';
  return row.progress ? `${row.progress.done} of ${row.progress.total}` : null;
}

export interface WorkingNowCardProps {
  state: LedgerState;
  rows: readonly WorkingRow[];
  now: Date;
  onRetry: () => void;
  canCancelJobs?: boolean;
  cancellingJobId?: string | null;
  cancelError?: string | null;
  onCancelJob?: (jobId: string) => void;
}

/** What Phil is running right now, with step counts and server-confirmed leadership Stop/Cancel. */
export function WorkingNowCard({
  state,
  rows,
  now,
  onRetry,
  canCancelJobs = false,
  cancellingJobId = null,
  cancelError = null,
  onCancelJob,
}: WorkingNowCardProps) {
  return (
    <section
      className={styles.card}
      aria-labelledby="phil-page-working"
      data-testid="phil-working-now"
    >
      <CardHead id="phil-page-working" icon={Clock} title="Working now" />
      {state.kind === 'loading' ? (
        <SurfaceState state="loading" shape="rows" lines={2} label="Loading what Phil is running" />
      ) : state.kind === 'error' ? (
        <SurfaceState
          state="error"
          surface="light"
          message="What Phil is running did not load."
          retry={onRetry}
        />
      ) : rows.length === 0 ? (
        <p className={styles.note}>Phil is not running anything right now.</p>
      ) : (
        <>
          <ul className={styles.list}>
            {rows.map((row) => {
              const step = stepLabel(row);
              const meta = [row.note, formatStarted(row.since, now)].filter(Boolean).join(' · ');
              const jobId = cancellableJobIdOf(row);
              const isCancelling = Boolean(jobId && cancellingJobId === jobId);
              return (
                <li key={row.id} className={styles.item}>
                  <span className={styles.itemText}>
                    <b>{row.title}</b>
                    {row.progress ? (
                      <span
                        className={styles.bar}
                        role="progressbar"
                        aria-label={`${row.title} progress`}
                        aria-valuemin={0}
                        aria-valuemax={row.progress.total}
                        aria-valuenow={row.progress.done}
                      >
                        <span
                          style={{ width: `${(row.progress.done / row.progress.total) * 100}%` }}
                        />
                      </span>
                    ) : null}
                    {meta ? <small>{meta}</small> : null}
                  </span>
                  {step ? <span className={styles.step}>{step}</span> : null}
                  {canCancelJobs && onCancelJob && jobId ? (
                    <button
                      type="button"
                      className={styles.btn}
                      onClick={() => onCancelJob(jobId)}
                      disabled={isCancelling}
                      aria-label={row.queued ? `Cancel ${row.title}` : `Stop ${row.title}`}
                    >
                      {isCancelling ? 'Stopping...' : row.queued ? 'Cancel' : 'Stop'}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {cancelError ? (
            <p className={styles.note} role="alert" data-testid="phil-working-cancel-error">
              {cancelError}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
