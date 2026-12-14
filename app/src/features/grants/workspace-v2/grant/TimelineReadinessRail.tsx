import React from 'react';
import TimelinePanel from './timeline/TimelinePanel';
import { GRANT_WORKSPACE_TOKENS as T, URGENT, grantsGlass } from '../grantWorkspaceTokens';
import type { RosterRow } from '../hooks/usePortfolioData';

/**
 * Persistent readiness rail (Wave A reshell).
 *
 * Timeline is demoted from a full stage to this always-visible element. It shows a
 * compact deadline readout derived from the application's own date, then discloses
 * the full milestone list (read and written through the existing `useGrantMilestones`
 * hook via `TimelinePanel`) so no milestone editing is lost. All values are real;
 * with no deadline it says so honestly rather than inventing a countdown.
 */

export interface TimelineReadinessRailProps {
  applicationId: string;
  nonprofitId?: string | null;
  roster?: RosterRow[];
  /** ISO date the application is due (reminder_date or linked NOFO deadline). */
  deadline?: string | null;
}

interface DeadlineReadout {
  label: string;
  urgent: boolean;
}

function readDeadline(deadline: string | null | undefined, now: Date): DeadlineReadout {
  if (typeof deadline !== 'string' || deadline.trim().length === 0) {
    return { label: 'No deadline set', urgent: false };
  }
  const due = new Date(deadline);
  if (Number.isNaN(due.getTime())) return { label: 'No deadline set', urgent: false };
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.round((due.getTime() - now.getTime()) / dayMs);
  if (days < 0) return { label: `Overdue by ${Math.abs(days)} days`, urgent: true };
  if (days === 0) return { label: 'Due today', urgent: true };
  return { label: `${days} days to deadline`, urgent: days <= 7 };
}

const TimelineReadinessRail: React.FC<TimelineReadinessRailProps> = ({
  applicationId,
  nonprofitId = null,
  roster = [],
  deadline = null,
}) => {
  const readout = readDeadline(deadline, new Date());

  return (
    <section
      aria-label="Timeline and readiness"
      style={{
        ...grantsGlass('surface'),
        borderRadius: '0.85rem',
        padding: '0.9rem 1rem',
        fontFamily: T.font,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', flexWrap: 'wrap' }}>
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            color: T.muted,
          }}
        >
          Readiness
        </span>
        <span
          style={{
            fontFamily: T.serif,
            fontSize: '1.05rem',
            letterSpacing: '-0.015em',
            fontWeight: 600,
            color: readout.urgent ? URGENT : T.ink,
          }}
        >
          {readout.label}
        </span>
      </div>

      <details>
        <summary
          style={{
            cursor: 'pointer',
            fontSize: '0.82rem',
            fontWeight: 600,
            color: T.gold,
          }}
        >
          Timeline and milestones
        </summary>
        <div style={{ marginTop: '0.75rem' }}>
          <TimelinePanel applicationId={applicationId} nonprofitId={nonprofitId} roster={roster} />
        </div>
      </details>
    </section>
  );
};

export default TimelineReadinessRail;
