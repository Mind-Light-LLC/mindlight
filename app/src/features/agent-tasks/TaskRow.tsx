import { useCallback, useState, type CSSProperties } from 'react';
import { Check, Clock, KeyRound, Pencil, RefreshCw, Undo2, X } from 'lucide-react';
import { assistantActions } from '@api';
import { GlassButton, GlassListRow } from '@components/ui/glass';
import { accentForTab } from '@features/phil';
import { trackApprovalDecision } from '@lib/monitoring';
import {
  DEAD_DRAFT_REASON,
  changesSinceLabel,
  statusLabelFor,
  taskTimestampLabel,
} from './agentTaskLedger';
import { withdrawAndAskPhil, type ReviseMode } from './taskEdit';
import { StagedFieldsEditor } from './StagedFieldsEditor';
import { WorkItemDomainReviewApp } from './reviewApps/WorkItemDomainReviewApp';
import { isDomainApproveBlocked } from './reviewApps/reviewAppModel';
import { proposerMarkLabel } from './taskProposer';
import { agentTaskRowDomId, workspaceLabelForTab, type AgentTaskRecord } from './types';

/**
 * One ledger row: workspace accent chip, title, status + timestamp, and for
 * approvers on pending items the inline Approve / Decline pair. Decisions run
 * only through the existing server-enforced endpoints (`work-item-approve`
 * re-runs the approver gate and stamps approved_by server-side); this row
 * never becomes the gate. Rows are removed only after the server confirms.
 *
 * A pending row whose draft can no longer run offers Re-draft instead of
 * Approve. That is not a nicety: rows written between 2026-07-25 and 2026-07-29
 * carry a draft shape the executor cannot read, so Approve on them has always
 * failed with "this draft action no longer has an execution handler". Offering
 * a button that cannot work is worse than offering none.
 *
 * A decidable row also offers Edit. When the proposal carries staged values,
 * Edit opens them in place (`StagedFieldsEditor`): the person corrects a value
 * and saves, and the row stays pending for the same approver. Otherwise Edit
 * withdraws it and revises it with Phil (`taskEdit.ts`). And Not now (set it aside for this viewer only until tomorrow
 * morning, see `setAside.ts`; it stays pending for everyone else). Both work the
 * same for Phil's proposals and an outside agent's.
 */

export interface TaskRowProps {
  record: AgentTaskRecord;
  userId: string | null;
  /** Called after any decision attempt so the ledger refetches real state. */
  onDecided: () => void;
  /** True when this viewer set the row aside ("Not now"). */
  setAside?: boolean;
  /** Present on decidable rows: sets the row aside, or brings it back. */
  onToggleSetAside?: (recordId: string) => void;
}

const chipStyle = (accent: string): CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.3rem',
  padding: '0.15rem 0.5rem',
  borderRadius: '999px',
  fontSize: '0.68rem',
  fontWeight: 800,
  letterSpacing: '0.02em',
  color: accent,
  background: 'rgba(255, 255, 255, 0.65)',
  border: `1px solid ${accent}`,
  whiteSpace: 'nowrap',
});

/** The outside-agent mark: same muted ink as the line it sits in, set apart by weight only. */
const proposerMarkStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.2rem',
  fontWeight: 700,
  whiteSpace: 'nowrap',
};

export function TaskRow({
  record,
  userId,
  onDecided,
  setAside = false,
  onToggleSetAside,
}: TaskRowProps): JSX.Element {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const stagedFields = record.stagedFields ?? [];
  const canEditInPlace = stagedFields.length > 0;
  const accent = accentForTab(record.workspaceTabId);
  const approveBlocked = isDomainApproveBlocked(record.domainReview);

  const onApprove = useCallback(async () => {
    if (busy || approveBlocked) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await assistantActions.executeWorkItem(record.sourceRowId, {
        userId,
        // What this screen reflected when the person decided (the org clock,
        // docs/engineering/ADR_ORG_CLOCK.md): recorded beside the decision.
        observedClock: record.orgClockAtLoad,
      });
      trackApprovalDecision('approved', Boolean(result.success), 'task_row', record.workspaceTabId);
      setNotice(result.success ? `Approved and ran "${record.title}".` : result.message);
    } catch {
      setNotice('That action could not run. Try again in a moment.');
    } finally {
      setBusy(false);
      onDecided();
    }
  }, [
    approveBlocked,
    busy,
    record.sourceRowId,
    record.title,
    record.orgClockAtLoad,
    record.workspaceTabId,
    userId,
    onDecided,
  ]);

  const onDecline = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await assistantActions.rejectWorkItem(record.sourceRowId, {
        note: 'Declined from the Tasks surface.',
        expectedEntityVersion: record.entityVersion,
      });
      const failed = Boolean(
        result && typeof result === 'object' && 'error' in result && result.error,
      );
      trackApprovalDecision('declined', !failed, 'task_row', record.workspaceTabId);
      setNotice(
        failed
          ? 'Could not decline that action. It may already be resolved.'
          : `Declined "${record.title}".`,
      );
    } catch {
      setNotice('Could not decline that action. It may already be resolved.');
    } finally {
      setBusy(false);
      onDecided();
    }
  }, [
    busy,
    record.sourceRowId,
    record.title,
    record.entityVersion,
    record.workspaceTabId,
    onDecided,
  ]);

  /**
   * Re-draft (a dead row) or Edit with Phil (no values to correct in place):
   * withdraw, then hand Phil the prompt (`withdrawAndAskPhil` in taskEdit.ts).
   */
  const onRevise = useCallback(
    async (mode: ReviseMode) => {
      if (busy) return;
      setBusy(true);
      setNotice(null);
      try {
        setNotice(await withdrawAndAskPhil(record, mode, userId));
      } finally {
        setBusy(false);
        onDecided();
      }
    },
    [busy, record, userId, onDecided],
  );

  const statusLabel = statusLabelFor(record);
  const timestamp = taskTimestampLabel(record);
  const subtitleParts = [timestamp];
  if (record.status === 'failed') {
    subtitleParts.push(record.failureNote ?? 'Task failed');
  } else if (record.canRedraft) {
    subtitleParts.push(DEAD_DRAFT_REASON);
  } else if (record.description) {
    subtitleParts.push(record.description);
  }
  // What landed on the organization after Phil looked (the org clock,
  // docs/engineering/ADR_ORG_CLOCK.md): information for the approver, never a
  // refusal, and never the integer itself.
  if (record.status === 'needs_approval' && (record.changesSinceProposal ?? 0) > 0) {
    subtitleParts.push(changesSinceLabel(record.changesSinceProposal ?? 0));
  }
  const textParts = subtitleParts.filter(Boolean);
  // An outside agent's proposal names the key that staged it, beside the
  // timestamp. Phil's rows carry no proposer and keep the plain line.
  const proposerMark = record.proposer ? proposerMarkLabel(record.proposer, userId) : null;
  const subtitle = proposerMark ? (
    <>
      {textParts.length > 0 ? `${textParts[0]} · ` : null}
      <span style={proposerMarkStyle} data-testid="task-row-proposer">
        <KeyRound size={11} aria-hidden />
        {proposerMark}
      </span>
      {textParts.length > 1 ? ` · ${textParts.slice(1).join(' · ')}` : null}
    </>
  ) : (
    textParts.join(' · ')
  );

  const clearBtn = { size: 'sm' as const, tone: 'clear' as const, disabled: busy };
  const redraftControls = (
    <span data-ph-safe="" style={{ display: 'inline-flex', gap: '0.45rem', flexShrink: 0 }}>
      <GlassButton
        size="sm"
        tone="gold"
        disabled={busy}
        data-ml-action="approvals.redraft"
        aria-label={`Ask Phil to draft again: ${record.title}`}
        onClick={() => void onRevise('redraft')}
      >
        <RefreshCw size={14} aria-hidden /> {busy ? 'Working' : 'Re-draft'}
      </GlassButton>
      <GlassButton
        {...clearBtn}
        data-ml-action="approvals.decline"
        aria-label={`Decline: ${record.title}`}
        onClick={() => void onDecline()}
      >
        <X size={14} aria-hidden /> Decline
      </GlassButton>
    </span>
  );

  const trailing = record.canRedraft ? (
    redraftControls
  ) : record.canDecide ? (
    <span
      data-ph-safe=""
      style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '0.45rem', flexShrink: 0 }}
    >
      <GlassButton
        size="sm"
        tone="gold"
        disabled={busy || approveBlocked}
        data-ml-action="approvals.approve"
        aria-label={`Approve and run: ${record.title}`}
        onClick={() => void onApprove()}
      >
        <Check size={14} aria-hidden /> {busy ? 'Working' : 'Approve'}
      </GlassButton>
      <GlassButton
        {...clearBtn}
        data-ml-action="approvals.decline"
        aria-label={`Decline: ${record.title}`}
        onClick={() => void onDecline()}
      >
        <X size={14} aria-hidden /> Decline
      </GlassButton>
      <GlassButton
        {...clearBtn}
        data-ml-action="approvals.edit"
        aria-label={
          canEditInPlace ? `Edit values: ${record.title}` : `Edit with Phil: ${record.title}`
        }
        aria-expanded={canEditInPlace ? editing : undefined}
        onClick={() =>
          canEditInPlace ? (setNotice(null), setEditing((o) => !o)) : void onRevise('edit')
        }
      >
        <Pencil size={14} aria-hidden /> Edit
      </GlassButton>
      {onToggleSetAside ? (
        <GlassButton
          {...clearBtn}
          data-ml-action="approvals.set_aside"
          aria-label={
            setAside ? `Bring back: ${record.title}` : `Not now, set aside for you: ${record.title}`
          }
          onClick={() => onToggleSetAside(record.id)}
        >
          {setAside ? <Undo2 size={14} aria-hidden /> : <Clock size={14} aria-hidden />}{' '}
          {setAside ? 'Bring back' : 'Not now'}
        </GlassButton>
      ) : null}
    </span>
  ) : (
    <span
      data-ph-safe=""
      style={{ fontSize: '0.72rem', fontWeight: 700, color: accent, whiteSpace: 'nowrap' }}
    >
      {statusLabel}
    </span>
  );

  return (
    <li
      id={agentTaskRowDomId(record.id)}
      tabIndex={-1}
      style={{ listStyle: 'none', outlineOffset: '2px' }}
      aria-label={`${workspaceLabelForTab(record.workspaceTabId)} task, ${statusLabel}: ${record.title}`}
    >
      <GlassListRow
        as="div"
        title={record.title}
        subtitle={subtitle}
        leading={
          <span data-ph-safe="" style={chipStyle(accent)}>
            {workspaceLabelForTab(record.workspaceTabId)}
          </span>
        }
        trailing={trailing}
        style={{ borderLeft: `4px solid ${accent}` }}
        data-testid={`task-row-${record.id}`}
      />
      {record.domainReview ? (
        <WorkItemDomainReviewApp
          review={record.domainReview}
          mode="inline"
          defaultExpanded={record.status === 'needs_approval'}
        />
      ) : null}
      {editing && record.canDecide ? (
        <StagedFieldsEditor
          key={`${record.sourceRowId}:${record.entityVersion ?? ''}`}
          record={record}
          fields={stagedFields}
          onCancel={() => setEditing(false)}
          onSaved={(line) => {
            setEditing(false);
            setNotice(line);
            onDecided();
          }}
        />
      ) : null}
      {notice ? (
        <p
          role="status"
          style={{ margin: '0.25rem 0 0', fontSize: '0.74rem', fontWeight: 600, opacity: 0.8 }}
        >
          {notice}
        </p>
      ) : null}
    </li>
  );
}
