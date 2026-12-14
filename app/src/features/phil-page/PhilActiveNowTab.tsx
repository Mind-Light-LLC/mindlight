import { ChevronRight, MessageSquare } from 'lucide-react';
import { SurfaceState } from '@components/ui/SurfaceState';
import { PhilLoopHealthSection } from './PhilLoopHealthCard';
import { CardHead, NeedsYouCard, WorkingNowCard, reviewTabForRecord } from './PhilPageCards';
import { DoorsCard } from './PhilReachCards';
import { buildRecentConversations } from './philPageNow';
import type { PhilPageData, PhilPageLog } from './usePhilPageData';
import styles from './philPage.module.css';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Conversations in the last hour, one row per person and conversation, from the
 * turns the page has loaded. Each row opens its newest turn in Activity.
 */
export function RecentConversationsCard({
  log,
  now,
  onOpenTurn,
}: {
  log: PhilPageLog;
  now: Date;
  onOpenTurn: (turnId: string) => void;
}) {
  const conversations = log.readable ? buildRecentConversations(log.rows, now) : [];
  return (
    <section
      className={styles.card}
      aria-labelledby="phil-page-recent"
      data-testid="phil-recent-conversations"
    >
      <CardHead id="phil-page-recent" icon={MessageSquare} title="Conversations in the last hour" />
      {!log.readable ? (
        <p className={styles.note}>
          Conversations are open to workspace owners and admins. Ask one of them to check here.
        </p>
      ) : log.loading ? (
        <SurfaceState state="loading" shape="rows" lines={2} label="Loading recent conversations" />
      ) : log.error && log.rows.length === 0 ? (
        <SurfaceState
          state="error"
          surface="light"
          message="Recent conversations did not load."
          retry={log.retry}
        />
      ) : conversations.length === 0 ? (
        <p className={styles.note}>Nobody has talked with Phil in the last hour.</p>
      ) : (
        <ul className={styles.rows}>
          {conversations.map((conversation) => (
            <li key={conversation.key}>
              <button
                type="button"
                className={styles.convRow}
                onClick={() => onOpenTurn(conversation.openTurnId)}
                aria-label={`Open ${conversation.who}'s conversation in Activity`}
              >
                <span className={styles.rowText}>
                  <b>{conversation.who}</b>
                  <small>
                    {conversation.door}, {conversation.span}
                  </small>
                </span>
                <span className={styles.tnum}>{plural(conversation.turns, 'turn', 'turns')}</span>
                <small>{conversation.summary}</small>
                <ChevronRight size={16} aria-hidden="true" className={styles.chevron} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Active now: every door, the last hour's conversations, then what waits and what runs. */
export function PhilActiveNowTab({
  data,
  now,
  onOpenTurn,
}: {
  data: PhilPageData;
  now: Date;
  onOpenTurn: (turnId: string) => void;
}) {
  return (
    <>
      <DoorsCard doors={data.doors} usage={data.channelUsage} now={now} />
      <div className={styles.grid2}>
        <RecentConversationsCard log={data.log} now={now} onOpenTurn={onOpenTurn} />
        <div className={styles.panelStack}>
          <NeedsYouCard
            state={data.ledger}
            waiting={data.waiting}
            now={now}
            onReview={(record) => data.openTab(reviewTabForRecord(record))}
            onRetry={data.retryLedger}
          />
          <WorkingNowCard
            state={data.ledger}
            rows={data.working}
            now={now}
            onRetry={data.retryLedger}
            canCancelJobs={data.jobControl.canCancel}
            cancellingJobId={data.jobControl.cancellingJobId}
            cancelError={data.jobControl.error}
            onCancelJob={(jobId) => void data.jobControl.cancel(jobId)}
          />
        </div>
      </div>
      <PhilLoopHealthSection now={now} />
    </>
  );
}
