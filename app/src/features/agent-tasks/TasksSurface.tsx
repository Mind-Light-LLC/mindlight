import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { ListChecks } from 'lucide-react';
import { EmptyState, GlassButton, SkeletonRow } from '@components/ui/glass';
import { typography } from '@styles/tokens';
import { FocusedWorkItemSheet } from './FocusedWorkItemSheet';
import { TaskDraftRow } from './TaskDraftRow';
import { TaskRow } from './TaskRow';
import { useSetAside } from './setAside';
import { draftRecordId, useTaskDrafts } from './taskDrafts';
import { useAgentTaskLedger } from './useAgentTaskLedger';
import { AGENT_TASKS_HEADING_ID, type AgentTaskRecord } from './types';

/**
 * The workspace Tasks surface: every agent task grouped as Needs your
 * approval / Running / Recent, with inline decisions for approvers. This is
 * the record; chat stays an input method. Rows come only from real
 * `phil_work_items` and `phil_jobs` records, errors render as a visible
 * retry state (never a silent empty), and with no tasks the surface says so
 * plainly.
 */

export interface TasksSurfaceProps {
  nonprofitId: string;
  userId: string | null;
  /** True when the viewer holds a leadership role; the server re-enforces regardless. */
  viewerCanApprove: boolean;
  /** Section heading text. Defaults to "Tasks"; the Home trail passes "On the trail". */
  heading?: string;
  /**
   * Content rendered inside the section, above the agent-task groups. Used to
   * fold the Home trail's teammate tasks into this surface. Renders in every
   * state (including the zero-agent-record empty state) so those tasks still
   * show when Phil has no records yet.
   */
  beforeGroups?: ReactNode;
  /** Reports the needs-your-approval count whenever it changes, for the Phil orb. */
  onAttentionCountChange?: (count: number) => void;
  /** Optional focused workItem UUID override for testing 1-tap deep-link sign-off. */
  focusedWorkItemId?: string | null;
}

/**
 * SCENE INK, and why it is a two-step fallback.
 *
 * This surface has exactly one consumer, the Home "Today" view, and Today runs
 * its own `--td-*` palette on a painted sky rather than the workspace's
 * `--ml-*` surfaces. Until 2026-08-25 the three text colours here were frozen
 * palette constants, and they failed in OPPOSITE scenes, which is why the
 * report was "black in dark mode and white in light mode":
 *
 *   colors.textPrimary  #1a1a1a   morning 16.11:1     evening  1.08:1  <- gone
 *   colors.textMuted    #999999   morning  2.64:1 <-  evening  6.61:1
 *                                         washed out
 *
 * So the heading disappeared at night and the labels around it disappeared by
 * day. Neither is a styling nit: "On the trail" is the only thing naming the
 * section a director is meant to work from.
 *
 * `--td-*` first because that is the palette of the sky this actually sits on,
 * `--ml-*` second so the surface is still correct if it is ever mounted on a
 * normal workspace tab, and the old literal last so a test harness outside both
 * gets a sane value rather than an empty string.
 */
const SCENE_INK = 'var(--td-ink, var(--ml-color-text-primary, #1a1a1a))';
const SCENE_MUTED = 'var(--td-muted, var(--ml-color-text-muted, #999999))';

const RECENT_COLLAPSED_COUNT = 8;

const groupHeadingStyle: CSSProperties = {
  margin: '1.1rem 0 0.4rem',
  fontFamily: typography.family,
  fontSize: '0.72rem',
  fontWeight: 900,
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  color: SCENE_MUTED,
};

const listStyle: CSSProperties = {
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5rem',
};

function TaskGroup({
  heading,
  records,
  userId,
  onDecided,
  setAside = false,
  onToggleSetAside,
}: {
  heading: string;
  records: AgentTaskRecord[];
  userId: string | null;
  onDecided: () => void;
  setAside?: boolean;
  onToggleSetAside?: (recordId: string) => void;
}): JSX.Element | null {
  if (records.length === 0) return null;
  return (
    <div>
      <h3 style={groupHeadingStyle}>{heading}</h3>
      <ul style={listStyle} aria-label={heading}>
        {records.map((record) => (
          <TaskRow
            key={record.id}
            record={record}
            userId={userId}
            onDecided={onDecided}
            setAside={setAside}
            onToggleSetAside={record.canDecide ? onToggleSetAside : undefined}
          />
        ))}
      </ul>
    </div>
  );
}

function DraftGroup({
  heading,
  drafts,
  setAside = false,
  onToggleSetAside,
}: {
  heading: string;
  drafts: ReturnType<typeof useTaskDrafts>['drafts'];
  setAside?: boolean;
  onToggleSetAside: (recordId: string) => void;
}): JSX.Element | null {
  if (drafts.length === 0) return null;
  return (
    <div>
      <h3 style={groupHeadingStyle}>{heading}</h3>
      <ul style={listStyle} aria-label={heading}>
        {drafts.map((draft) => (
          <TaskDraftRow
            key={draft.runId}
            draft={draft}
            setAside={setAside}
            onToggleSetAside={onToggleSetAside}
          />
        ))}
      </ul>
    </div>
  );
}

export function TasksSurface({
  nonprofitId,
  userId,
  viewerCanApprove,
  heading = 'Tasks',
  beforeGroups,
  onAttentionCountChange,
  focusedWorkItemId,
}: TasksSurfaceProps): JSX.Element {
  const { records, needsApproval, running, recent, loading, error, refetch } = useAgentTaskLedger(
    nonprofitId,
    viewerCanApprove,
  );
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [showSetAside, setShowSetAside] = useState(false);
  // "Not now" is this viewer's alone: the rows stay pending for everyone else.
  const setAsideState = useSetAside(nonprofitId, userId);
  const waiting = needsApproval.filter((r) => !setAsideState.ids.has(r.id));
  const setAsideRecords = needsApproval.filter((r) => setAsideState.ids.has(r.id));
  // Suggest drafts from widget tasks sit beside the approvals: one pane for Phil's work.
  const taskDrafts = useTaskDrafts(nonprofitId);
  const drafts = taskDrafts.drafts.filter((d) => !setAsideState.ids.has(draftRecordId(d)));
  const setAsideDrafts = taskDrafts.drafts.filter((d) => setAsideState.ids.has(draftRecordId(d)));
  const setAsideCount = setAsideRecords.length + setAsideDrafts.length;

  const needsApprovalCount = waiting.length;
  useEffect(() => {
    onAttentionCountChange?.(needsApprovalCount);
  }, [needsApprovalCount, onAttentionCountChange]);

  const visibleRecent = showAllRecent ? recent : recent.slice(0, RECENT_COLLAPSED_COUNT);
  const hiddenRecent = recent.length - visibleRecent.length;
  const activeCount = needsApproval.length + running.length + drafts.length;

  let body: JSX.Element;
  if (loading) {
    body = (
      <div role="status" aria-label="Loading tasks" style={listStyle}>
        <SkeletonRow />
        <SkeletonRow />
        <SkeletonRow />
      </div>
    );
  } else if (error) {
    body = (
      <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <span style={{ fontFamily: typography.family, fontSize: '0.85rem', fontWeight: 600 }}>
          Could not load tasks.
        </span>
        <GlassButton size="sm" tone="clear" onClick={refetch}>
          Retry
        </GlassButton>
      </div>
    );
  } else if (records.length === 0 && taskDrafts.drafts.length === 0) {
    body = (
      <EmptyState
        icon={ListChecks}
        title="No agent tasks yet"
        description="When Phil starts work for your team, every task shows up here."
        size="sm"
        surface="light"
      />
    );
  } else {
    body = (
      <>
        <TaskGroup
          heading="Needs your approval"
          records={waiting}
          userId={userId}
          onDecided={refetch}
          onToggleSetAside={setAsideState.setAside}
        />
        <DraftGroup
          heading="Drafts from your tasks"
          drafts={drafts}
          onToggleSetAside={setAsideState.setAside}
        />
        {setAsideCount > 0 ? (
          showSetAside ? (
            <>
              <TaskGroup
                heading="Set aside for you"
                records={setAsideRecords}
                userId={userId}
                onDecided={refetch}
                setAside
                onToggleSetAside={setAsideState.bringBack}
              />
              <DraftGroup
                heading={
                  setAsideRecords.length > 0 ? 'Drafts set aside for you' : 'Set aside for you'
                }
                drafts={setAsideDrafts}
                setAside
                onToggleSetAside={setAsideState.bringBack}
              />
            </>
          ) : (
            <GlassButton
              size="sm"
              tone="clear"
              style={{ marginTop: '0.5rem' }}
              aria-label={`Show ${setAsideCount} set aside for you. They are still waiting for you.`}
              onClick={() => setShowSetAside(true)}
            >
              Set aside for you ({setAsideCount})
            </GlassButton>
          )
        ) : null}
        <TaskGroup heading="Running" records={running} userId={userId} onDecided={refetch} />
        <TaskGroup heading="Recent" records={visibleRecent} userId={userId} onDecided={refetch} />
        {hiddenRecent > 0 ? (
          <GlassButton
            size="sm"
            tone="clear"
            style={{ marginTop: '0.5rem' }}
            onClick={() => setShowAllRecent(true)}
          >
            Show all recent tasks ({recent.length})
          </GlassButton>
        ) : null}
      </>
    );
  }

  return (
    <section
      aria-labelledby={AGENT_TASKS_HEADING_ID}
      data-testid="tasks-surface"
      style={{ marginTop: '2rem' }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem' }}>
        <h2
          id={AGENT_TASKS_HEADING_ID}
          tabIndex={-1}
          style={{
            margin: 0,
            fontFamily: typography.family,
            fontSize: '1.05rem',
            fontWeight: 800,
            color: SCENE_INK,
          }}
        >
          {heading}
        </h2>
        {activeCount > 0 ? (
          <span
            style={{
              fontFamily: typography.family,
              fontSize: '0.72rem',
              fontWeight: 800,
              color: SCENE_MUTED,
            }}
          >
            {activeCount} active
          </span>
        ) : null}
      </div>
      {beforeGroups}
      {body}
      <FocusedWorkItemSheet
        records={records}
        loading={loading}
        error={error}
        userId={userId}
        viewerCanApprove={viewerCanApprove}
        onDecided={refetch}
        onRetry={refetch}
        focusedWorkItemId={focusedWorkItemId}
      />
    </section>
  );
}
