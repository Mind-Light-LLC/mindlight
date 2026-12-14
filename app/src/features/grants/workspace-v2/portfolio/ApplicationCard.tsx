import React from 'react';
import { Trash2, ArrowRight } from 'lucide-react';
import { GRANT_WORKSPACE_TOKENS as T, URGENT, grantsGlass } from '../grantWorkspaceTokens';
import type { EnrichedApplicationRow, RosterRow } from '../hooks/usePortfolioData';
import {
  applicationFunder,
  applicationTitle,
  formatDeadlineBadge,
  isAskedByText,
} from './applicationDisplay';
import { toDisplayStatus, answerProgress, formatCompactAmount } from './statusModel';
import { resolveApplicationDeadline } from './deadlineModel';
import { rosterDisplayName } from './rosterDisplay';
import AssigneeSelect from './AssigneeSelect';
import TrailDots from './TrailDots';
import { nextMoveForApplication, trailStageIndex } from './trailStage';
import styles from './grantOverview.module.css';

export interface ApplicationCardProps {
  application: EnrichedApplicationRow;
  rosterByTeamId: Map<string, RosterRow>;
  roster: readonly RosterRow[];
  onAssigneeChanged?: () => void;
  onOpen: (applicationId: string) => void;
  onDelete?: (applicationId: string) => void;
  canDelete?: boolean;
  compact?: boolean;
  now?: Date;
}

const ApplicationCard: React.FC<ApplicationCardProps> = ({
  application,
  rosterByTeamId,
  roster,
  onAssigneeChanged,
  onOpen,
  onDelete,
  canDelete = false,
  compact = false,
  now,
}) => {
  const status = toDisplayStatus(application.status);
  const title = applicationTitle(application);
  const funder = applicationFunder(application);
  const deadline = resolveApplicationDeadline(application, now ?? new Date());
  const deadlineBadge = formatDeadlineBadge(
    application.reminder_date ?? application.grant_opportunity?.deadline,
  );
  const askedByText = isAskedByText(application);
  const progress = answerProgress(application.question_answers, application.writing_progress);
  const assignee = application.assignee_id
    ? rosterByTeamId.get(application.assignee_id)
    : undefined;
  const nextMove = nextMoveForApplication(
    application,
    assignee ? rosterDisplayName(assignee) : null,
    {
      windowClosed: deadline.windowClosed,
    },
  );
  const awarded = status.key === 'awarded';
  const amount = awarded ? application.amount_awarded : application.amount_requested;
  const isAssembled = Boolean(application.phil_drafted_at) || status.key === 'in_review';
  const philSummary = isAssembled
    ? `Phil assembled the packet${progress.total > 0 ? ` (${progress.answered} of ${progress.total} sections complete)` : ''}.`
    : progress.total > 0
      ? `Phil drafted ${progress.answered} of ${progress.total} sections from your Answer Library.`
      : 'Phil reads the NOFO and fills deadline, requirements and eligibility.';
  const open = () => onOpen(application.id);
  return (
    <article
      className={compact ? styles.applicationRow : styles.applicationCard}
      style={grantsGlass('surface')}
    >
      <div
        aria-hidden="true"
        style={{
          display: 'inline-flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: '3.2rem',
          padding: '0.35rem 0.45rem',
          borderRadius: '0.55rem',
          border: `1px solid ${T.borderSubtle}`,
          background: T.bgSurface,
        }}
      >
        <span
          style={{
            fontSize: '0.62rem',
            fontWeight: 700,
            letterSpacing: '0.1em',
            color: T.muted,
          }}
        >
          {deadlineBadge ? deadlineBadge.month : 'DATE'}
        </span>
        <span
          style={{
            fontSize: '1.1rem',
            fontWeight: 650,
            lineHeight: 1.1,
            color: deadline.late ? URGENT : T.ink,
          }}
        >
          {deadlineBadge ? deadlineBadge.day : 'TBD'}
        </span>
      </div>
      <div className={styles.identity}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
          <button
            type="button"
            className={styles.grantTitle}
            aria-label={`Open ${title} application`}
            onClick={open}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                open();
              }
            }}
          >
            {title}
          </button>
          <span className={styles.status}>{status.label}</span>
          {isAssembled ? (
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 600,
                padding: '0.15rem 0.45rem',
                borderRadius: '999px',
                background: T.goldSoft,
                color: T.gold,
              }}
            >
              Assembled
            </span>
          ) : status.key === 'drafting' && progress.total > 0 ? (
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 600,
                padding: '0.15rem 0.45rem',
                borderRadius: '999px',
                background: T.bgSurface,
                color: T.ink,
              }}
            >
              {`Drafting · ${progress.answered} of ${progress.total}`}
            </span>
          ) : null}
          {askedByText && (
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 600,
                padding: '0.15rem 0.45rem',
                borderRadius: '999px',
                border: `1px solid ${T.borderSubtle}`,
                background: T.bgSurface,
                color: T.muted,
              }}
            >
              Asked by text
            </span>
          )}
        </div>
        {funder !== title && <span className={styles.muted}>{funder}</span>}
        <span className={styles.muted}>{philSummary}</span>
      </div>
      <div className={styles.amount}>
        <strong>{formatCompactAmount(amount)}</strong>
        <span className={styles.muted}>{awarded ? 'awarded' : 'requested'}</span>
      </div>
      <div className={styles.progress}>
        <span style={{ color: deadline.late ? URGENT : deadline.windowClosed ? T.muted : T.ink }}>
          {deadline.label}
        </span>
        <span className={styles.muted}>
          {progress.total > 0
            ? `${progress.answered} of ${progress.total} answered (${progress.percent}%)`
            : 'No questions yet'}
        </span>
        <TrailDots stage={trailStageIndex(application)} />
      </div>
      <div className={styles.owner}>
        <AssigneeSelect
          applicationId={application.id}
          assigneeId={application.assignee_id ?? null}
          roster={roster}
          onChanged={onAssigneeChanged}
        />
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.nextAction} onClick={open}>
          {nextMove}
          <ArrowRight size={14} aria-hidden />
        </button>
        {canDelete && onDelete && (
          <button
            type="button"
            className={styles.remove}
            aria-label={`Remove ${title}`}
            title="Remove application"
            onClick={() => onDelete(application.id)}
          >
            <Trash2 size={15} aria-hidden />
          </button>
        )}
      </div>
    </article>
  );
};
export default ApplicationCard;
