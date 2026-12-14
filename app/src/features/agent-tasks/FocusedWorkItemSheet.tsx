import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { Check, KeyRound, Pencil, RefreshCw, X } from 'lucide-react';
import { assistantActions } from '@api';
import { GlassButton, GlassSheet, SkeletonRow } from '@components/ui/glass';
import { accentForTab } from '@features/phil';
import { trackEvent } from '@lib/monitoring';
import { typography } from '@styles/tokens';
import { DEAD_DRAFT_REASON, changesSinceLabel, taskTimestampLabel } from './agentTaskLedger';
import { withdrawAndAskPhil, type ReviseMode } from './taskEdit';
import { StagedFieldsEditor } from './StagedFieldsEditor';
import { isHiddenStagedKey } from './stagedFields';
import { visibleWorkItemDescription } from './workItemCopy';
import { WorkItemDomainReviewApp } from './reviewApps/WorkItemDomainReviewApp';
import { isDomainApproveBlocked } from './reviewApps/reviewAppModel';
import { proposerMarkLabel } from './taskProposer';
import { workspaceLabelForTab, type AgentTaskRecord } from './types';

/**
 * 1-tap authenticated mobile web sign-off sheet for `?workItem=<uuid>` deep links
 * emitted on iMessage and SMS. Uses the shared `GlassSheet` dialog contract and
 * delegates decisions to server-governed `executeWorkItem` / `rejectWorkItem`.
 */

export interface FocusedWorkItemSheetProps {
  records: readonly AgentTaskRecord[];
  loading: boolean;
  error: boolean;
  userId: string | null;
  viewerCanApprove: boolean;
  onDecided: () => void;
  onRetry: () => void;
  focusedWorkItemId?: string | null;
}

const INK = 'var(--ml-color-text-primary)';
const MUTED = 'var(--ml-color-text-muted)';
const col = (gap = '0.5rem'): CSSProperties => ({ display: 'flex', flexDirection: 'column', gap });
const touchBtn: CSSProperties = { minHeight: '2.75rem', justifyContent: 'center' };
const titleStyle: CSSProperties = { margin: 0, fontSize: '1.05rem', fontWeight: 800 };
const mutedStyle: CSSProperties = { margin: 0, fontSize: '0.82rem', color: MUTED };
const shellStyle: CSSProperties = {
  ...col('0.85rem'),
  maxWidth: '34rem',
  margin: '0 auto',
  padding: '1.1rem 1rem',
  fontFamily: typography.family,
  color: INK,
};
const topBarStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
};
const descStyle: CSSProperties = {
  margin: 0,
  padding: '0.75rem',
  borderRadius: '0.75rem',
  background: 'var(--ml-color-surface-card)',
  border: '1px solid var(--ml-color-border-subtle)',
  fontSize: '0.84rem',
  whiteSpace: 'pre-wrap',
};

const cleanId = (raw?: string | null): string | null =>
  typeof raw === 'string' ? raw.replace(/^\s*work_item:/, '').trim() || null : null;

const readUrlId = (): string | null =>
  typeof window === 'undefined'
    ? null
    : cleanId(new URLSearchParams(window.location.search).get('workItem'));

function stripWorkItemFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has('workItem')) return;
  url.searchParams.delete('workItem');
  const qs = url.searchParams.toString();
  window.history.replaceState(
    window.history.state,
    '',
    `${url.pathname}${qs ? `?${qs}` : ''}${url.hash}`,
  );
}

const DECIDED_MAP: Record<string, string> = {
  rejected: 'This item has already been declined.',
  cancelled: 'This item was cancelled.',
};

function decidedText(r: AgentTaskRecord): string {
  if (r.resolution && DECIDED_MAP[r.resolution]) return DECIDED_MAP[r.resolution];
  if (r.status === 'running') return 'This item has already been approved and is running now.';
  if (r.status === 'failed')
    return r.failureNote
      ? `This item already ran and reported an issue: ${r.failureNote}`
      : 'This item already ran and reported an issue.';
  return 'This item has already been approved and run.';
}

const hasErr = (res: unknown): boolean =>
  Boolean(res && typeof res === 'object' && 'error' in res && (res as { error?: unknown }).error);

export function FocusedWorkItemSheet(props: FocusedWorkItemSheetProps): JSX.Element | null {
  const { userId, viewerCanApprove, onDecided, onRetry, focusedWorkItemId } = props;
  const [urlId, setUrlId] = useState<string | null>(() => readUrlId());
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const sync = (): void => {
      setUrlId(readUrlId());
      setDismissedId(null);
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const rawTarget = focusedWorkItemId !== undefined ? cleanId(focusedWorkItemId) : urlId;
  useEffect(() => {
    setBusy(false);
    setNotice(null);
    setEditing(false);
    setDismissedId(null);
  }, [rawTarget]);

  const activeId = rawTarget && rawTarget !== dismissedId ? rawTarget : null;
  const record = activeId
    ? (props.records.find(
        (r) => r.source === 'work_item' && (r.sourceRowId === activeId || r.id === activeId),
      ) ?? null)
    : null;

  const handleClose = useCallback(() => {
    if (rawTarget) setDismissedId(rawTarget);
    setUrlId(null);
    stripWorkItemFromUrl();
  }, [rawTarget]);

  const run = useCallback(
    async (fn: (t: AgentTaskRecord) => Promise<string>, fallback: string) => {
      if (!record || busy) return;
      setBusy(true);
      setNotice(null);
      try {
        setNotice(await fn(record));
      } catch {
        setNotice(fallback);
      } finally {
        setBusy(false);
        onDecided();
      }
    },
    [busy, record, onDecided],
  );

  if (!activeId) return null;

  const accent = accentForTab(record?.workspaceTabId ?? 'phil');
  const proposer = record?.proposer
    ? proposerMarkLabel(record.proposer, userId)
    : 'Proposed by Phil';
  const approveBlocked = isDomainApproveBlocked(record?.domainReview);
  const btn = { disabled: busy, style: touchBtn };
  const stagedFields = (record?.stagedFields ?? []).filter(
    (field) => !isHiddenStagedKey(field.key, field.value) && !/^program id$/i.test(field.label),
  );
  const description = record?.description ? visibleWorkItemDescription(record.description) : '';

  const onApprove = () => {
    if (approveBlocked) return;
    void run(async (t) => {
      const res = await assistantActions.executeWorkItem(t.sourceRowId, {
        userId,
        observedClock: t.orgClockAtLoad,
      });
      trackEvent('approval_decided', {
        decision: 'approved',
        ok: Boolean(res.success),
        surface: 'focused_sheet',
        workspace_tab: t.workspaceTabId,
      });
      return res.success ? `Approved and ran "${t.title}".` : res.message;
    }, 'That action could not run. Try again in a moment.');
  };

  const onDecline = () =>
    void run(async (t) => {
      const res = await assistantActions.rejectWorkItem(t.sourceRowId, {
        note: 'Declined from the mobile sign-off sheet.',
        expectedEntityVersion: t.entityVersion,
      });
      const failed = hasErr(res);
      trackEvent('approval_decided', {
        decision: 'declined',
        ok: !failed,
        surface: 'focused_sheet',
        workspace_tab: t.workspaceTabId,
      });
      return failed
        ? 'Could not decline that action. It may already be resolved.'
        : `Declined "${t.title}".`;
    }, 'Could not decline that action. It may already be resolved.');

  const onRevise = (mode: ReviseMode) =>
    void run(
      (t) => withdrawAndAskPhil(t, mode, userId),
      'Could not update that proposal. It may already be resolved.',
    );

  return (
    <GlassSheet
      open
      onClose={handleClose}
      side="bottom"
      layer="workspaceDialog"
      aria-label="Review proposed workspace change"
      data-testid="focused-work-item-sheet"
    >
      <div style={shellStyle}>
        <div style={topBarStyle} data-ph-safe="">
          <span
            style={{
              padding: '0.18rem 0.55rem',
              borderRadius: '999px',
              fontSize: '0.7rem',
              fontWeight: 800,
              color: accent,
              border: `1px solid ${accent}`,
            }}
          >
            {record ? workspaceLabelForTab(record.workspaceTabId) : 'Workspace review'}
          </span>
          <GlassButton
            size="sm"
            tone="clear"
            data-ml-action="approvals.close_sheet"
            aria-label="Close review sheet"
            onClick={handleClose}
          >
            <X size={14} aria-hidden /> Close
          </GlassButton>
        </div>
        {props.loading ? (
          <div role="status" aria-label="Loading work item" style={col()}>
            <p style={mutedStyle}>Loading proposed change...</p>
            <SkeletonRow />
            <SkeletonRow />
          </div>
        ) : props.error ? (
          <div role="alert" style={col()}>
            <p style={titleStyle}>Could not load this work item right now.</p>
            <GlassButton size="sm" tone="clear" onClick={onRetry} style={touchBtn}>
              Retry
            </GlassButton>
          </div>
        ) : !record ? (
          <div role="status" data-testid="focused-work-item-missing" style={col()}>
            <h3 style={titleStyle}>Work item not found in this workspace</h3>
            <p style={mutedStyle}>
              This review link does not match a work item in your active workspace, or you may need
              to switch organizations.
            </p>
          </div>
        ) : record.status !== 'needs_approval' ? (
          <div role="status" data-testid="focused-work-item-decided" style={col()}>
            <h3 style={titleStyle}>{record.title}</h3>
            <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: accent }}>
              {decidedText(record)}
            </p>
            {record.domainReview ? (
              <WorkItemDomainReviewApp review={record.domainReview} mode="sheet" />
            ) : null}
            <p style={mutedStyle}>{taskTimestampLabel(record)}</p>
          </div>
        ) : (
          <div style={col('0.75rem')}>
            <div style={col('0.25rem')}>
              <h3 style={titleStyle}>{record.title}</h3>
              <p style={mutedStyle}>
                {record.proposer ? <KeyRound size={11} aria-hidden /> : null} {proposer} ·{' '}
                {taskTimestampLabel(record)}
                {(record.changesSinceProposal ?? 0) > 0
                  ? ` · ${changesSinceLabel(record.changesSinceProposal ?? 0)}`
                  : ''}
              </p>
            </div>
            {record.domainReview ? (
              <WorkItemDomainReviewApp review={record.domainReview} mode="sheet" />
            ) : null}
            {description ? <p style={descStyle}>{description}</p> : null}
            <p style={mutedStyle}>
              {record.canRedraft
                ? DEAD_DRAFT_REASON
                : viewerCanApprove
                  ? 'Requires human sign-off in Mind Light. Nothing runs until you approve.'
                  : 'Waiting for a workspace approver to sign off on this change.'}
            </p>
            {record.canRedraft ? (
              <div style={col()} data-ph-safe="">
                <GlassButton
                  {...btn}
                  size="md"
                  tone="gold"
                  data-ml-action="approvals.redraft"
                  onClick={() => onRevise('redraft')}
                >
                  <RefreshCw size={15} aria-hidden /> {busy ? 'Working' : 'Re-draft with Phil'}
                </GlassButton>
                <GlassButton
                  {...btn}
                  size="md"
                  tone="clear"
                  data-ml-action="approvals.decline"
                  onClick={onDecline}
                >
                  <X size={15} aria-hidden /> Decline
                </GlassButton>
              </div>
            ) : record.canDecide ? (
              <div style={col()} data-ph-safe="">
                <GlassButton
                  style={touchBtn}
                  disabled={busy || approveBlocked}
                  size="md"
                  tone="gold"
                  data-ml-action="approvals.approve"
                  onClick={onApprove}
                >
                  <Check size={15} aria-hidden /> {busy ? 'Working' : 'Approve & Run'}
                </GlassButton>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <GlassButton
                    {...btn}
                    size="sm"
                    tone="clear"
                    aria-expanded={stagedFields.length > 0 ? editing : undefined}
                    onClick={() =>
                      stagedFields.length > 0 ? setEditing((open) => !open) : onRevise('edit')
                    }
                  >
                    <Pencil size={14} aria-hidden />{' '}
                    {stagedFields.length > 0 ? 'Edit values' : 'Edit with Phil'}
                  </GlassButton>
                  <GlassButton {...btn} size="sm" tone="clear" onClick={onDecline}>
                    <X size={14} aria-hidden /> Decline
                  </GlassButton>
                </div>
              </div>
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
              <p role="status" style={{ margin: 0, fontSize: '0.8rem', fontWeight: 700 }}>
                {notice}
              </p>
            ) : null}
          </div>
        )}
      </div>
    </GlassSheet>
  );
}
