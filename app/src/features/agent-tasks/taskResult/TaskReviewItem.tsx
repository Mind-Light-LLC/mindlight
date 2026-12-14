import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { assistantActions } from '@api';
import { GlassButton } from '@components/ui/glass';
import { trackEvent } from '@lib/monitoring';
import { DEAD_DRAFT_REASON } from '../agentTaskLedger';
import { isDomainApproveBlocked } from '../reviewApps/reviewAppModel';
import { workspaceLabelForTab, type AgentTaskRecord } from '../types';
import { visibleWorkItemDescription } from '../workItemCopy';
import styles from './taskResult.module.css';

/**
 * One change a background task staged, waiting on a person. Approve and reject go through the
 * same governed path as every other approval (`assistantActions.executeWorkItem` /
 * `rejectWorkItem`), so the server checks the approver, the row's state and its version again.
 * There is no whole-task undo; each staged change is decided on its own.
 */

export interface TaskReviewItemProps {
  record: AgentTaskRecord;
  userId: string | null;
  viewerCanApprove: boolean;
  onDecided: () => void;
}

const hasError = (res: unknown): boolean =>
  Boolean(res && typeof res === 'object' && 'error' in res && (res as { error?: unknown }).error);

export function TaskReviewItem({
  record,
  userId,
  viewerCanApprove,
  onDecided,
}: TaskReviewItemProps): JSX.Element {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const description = record.description ? visibleWorkItemDescription(record.description) : '';
  const approveBlocked = isDomainApproveBlocked(record.domainReview);

  const run = async (fn: () => Promise<string>, fallback: string): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      setNotice(await fn());
    } catch {
      setNotice(fallback);
    } finally {
      setBusy(false);
      onDecided();
    }
  };

  const approve = () =>
    void run(async () => {
      const res = await assistantActions.executeWorkItem(record.sourceRowId, {
        userId,
        observedClock: record.orgClockAtLoad,
      });
      trackEvent('approval_decided', {
        decision: 'approved',
        ok: Boolean(res.success),
        surface: 'agent_task_result',
        workspace_tab: record.workspaceTabId,
      });
      return res.success ? `Approved and ran "${record.title}".` : res.message;
    }, 'That change could not run. Try again in a moment.');

  const reject = () =>
    void run(async () => {
      const res = await assistantActions.rejectWorkItem(record.sourceRowId, {
        note: 'Rejected from the background task result.',
        expectedEntityVersion: record.entityVersion,
      });
      const failed = hasError(res);
      trackEvent('approval_decided', {
        decision: 'declined',
        ok: !failed,
        surface: 'agent_task_result',
        workspace_tab: record.workspaceTabId,
      });
      return failed
        ? 'Could not reject that change. It may already be decided.'
        : `Rejected "${record.title}".`;
    }, 'Could not reject that change. It may already be decided.');

  return (
    <li className={styles.item} data-testid="task-review-item">
      <div className={styles.itemHead}>
        <span className={styles.itemTitle}>{record.title}</span>
        <span className={styles.itemWs}>{workspaceLabelForTab(record.workspaceTabId)}</span>
      </div>
      {description ? <p className={styles.itemDesc}>{description}</p> : null}
      {record.canRedraft ? <p className={styles.muted}>{DEAD_DRAFT_REASON}</p> : null}
      {record.canDecide || record.canRedraft ? (
        <div className={styles.itemActions}>
          {record.canDecide ? (
            <GlassButton
              size="sm"
              tone="gold"
              disabled={busy || approveBlocked}
              data-ml-action="agent_task_result.approve"
              onClick={approve}
            >
              <Check size={14} aria-hidden /> {busy ? 'Working' : 'Approve'}
            </GlassButton>
          ) : null}
          <GlassButton
            size="sm"
            tone="clear"
            disabled={busy}
            data-ml-action="agent_task_result.reject"
            onClick={reject}
          >
            <X size={14} aria-hidden /> Reject
          </GlassButton>
        </div>
      ) : (
        <p className={styles.muted}>
          {viewerCanApprove
            ? 'This change cannot be decided from here. Open Phil to review it.'
            : 'Waiting for a workspace approver to sign off on this change.'}
        </p>
      )}
      {notice ? (
        <p role="status" className={styles.notice}>
          {notice}
        </p>
      ) : null}
    </li>
  );
}
