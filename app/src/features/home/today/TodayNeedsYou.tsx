import React, { useEffect } from 'react';
import {
  useAgentTaskLedger,
  workspaceLabelForTab,
  type AgentTaskRecord,
} from '@features/agent-tasks';
import { firstSentence } from '../firstSentence';
import { askedByTextChipFor } from './todayModel';
import styles from './today.module.css';

export interface TodayNeedsYouProps {
  nonprofitId: string;
  viewerCanApprove: boolean;
  setActiveTab: (tabId: string) => void;
  onAttentionCountChange?: (count: number) => void;
}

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

function resolveDestinationTab(record: AgentTaskRecord): string {
  const root = (record.workspaceTabId ?? '').trim().split(':')[0] ?? '';
  return DOMAIN_APPROVAL_TABS.has(root) ? root : 'home:phil';
}

export const TodayNeedsYou: React.FC<TodayNeedsYouProps> = ({
  nonprofitId,
  viewerCanApprove,
  setActiveTab,
  onAttentionCountChange,
}) => {
  const {
    needsApproval = [],
    loading,
    error,
    refetch,
  } = useAgentTaskLedger(nonprofitId, viewerCanApprove);
  const items = needsApproval;

  useEffect(() => {
    onAttentionCountChange?.(items.length);
  }, [items.length, onAttentionCountChange]);

  return (
    <section className={styles.hero} aria-label="Needs you" data-testid="today-needs-you">
      <div className={styles.heroKicker} data-ph-safe="">
        Needs you {items.length > 0 ? `· ${items.length}` : ''} ·{' '}
        {loading ? 'Checking queue' : `${items.length} waiting on your word`}
      </div>
      {error ? (
        <div
          className={styles.trailEmpty}
          role="alert"
          data-testid="today-needs-you-error"
          data-ph-safe=""
        >
          <span>Could not load items waiting on your approval.</span>{' '}
          <button
            type="button"
            className={styles.btnQuiet}
            data-ml-action="approvals.retry_queue"
            onClick={() => void refetch()}
          >
            Try again
          </button>
        </div>
      ) : loading && items.length === 0 ? (
        <div className={styles.trailEmpty} data-testid="today-needs-you-loading" data-ph-safe="">
          Loading approvals waiting on you...
        </div>
      ) : items.length === 0 ? (
        <div className={styles.trailEmpty} data-testid="today-needs-you-empty" data-ph-safe="">
          No approvals waiting on you right now.
        </div>
      ) : (
        <div className={styles.trail}>
          {items.map((record, index) => {
            const chip = askedByTextChipFor(record);
            const summary = firstSentence(record.description);
            const workspaceLabel = workspaceLabelForTab(record.workspaceTabId);
            const dest = resolveDestinationTab(record);
            const isPrimary = index === 0 || chip !== null;
            return (
              <div
                key={record.id}
                className={`${styles.trailRow} ${styles.trailRowStatic}`}
                data-testid={`today-needs-you-row-${record.id}`}
              >
                <div className={styles.trailIco} aria-hidden="true">
                  {index + 1}
                </div>
                <div className={styles.trailBody}>
                  <div className={styles.trailTitle}>
                    {record.title}{' '}
                    {chip ? (
                      <span className={styles.trailChip} data-testid="today-asked-by-text-chip">
                        {chip}
                      </span>
                    ) : null}
                  </div>
                  <div className={styles.trailSub}>
                    {summary ? `${summary} · ` : ''}
                    {workspaceLabel}
                  </div>
                </div>
                <button
                  type="button"
                  data-ph-safe=""
                  data-ml-action="approvals.open_from_today"
                  className={isPrimary ? styles.btnGold : styles.btnQuiet}
                  onClick={() => setActiveTab(dest)}
                >
                  {isPrimary ? 'Read and approve' : 'Review'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
