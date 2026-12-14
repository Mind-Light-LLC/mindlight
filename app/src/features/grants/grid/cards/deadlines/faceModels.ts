/**
 * What the Deadlines and "Waiting for sign-off" faces show at each size, from the page's
 * one read. Pure, so the card draws exactly this and the tests pin it. A figure the record
 * does not hold is absent, and the face says so in one plain sentence.
 */
import type { CalendarModel, StencilView } from '@features/widgets';
import type { GrantsPageData } from '../../data/GrantsPageDataProvider';
import {
  applicationFunder,
  applicationTitle,
  type EnrichedApplicationRow,
} from '../../../workspace-v2/portfolio/applicationDisplay';
import {
  resolveApplicationDeadline,
  type ResolvedDeadline,
} from '../../../workspace-v2/portfolio/deadlineModel';
import {
  deadlineCountdown,
  isOpenStatus,
  toDisplayStatus,
} from '../../../workspace-v2/portfolio/statusModel';
import { trailStageIndex } from '../../../workspace-v2/portfolio/trailStage';

/**
 * The four ways a face is drawn: the grid's `CardSizeClass`, restated here until the grid
 * UI is exported from `@features/widgets`. Same members, so either passes for the other.
 */
export type FaceSize = '1x1' | 'wide' | 'tall' | 'large';

/** The number on a face and the words after it, so only the number animates. */
export interface FaceFigure {
  value: number;
  unit: string;
}

/** Every face is loading, could not load (the frame offers retry), empty, or ready. */
export type FaceModel<Ready> =
  | { state: 'loading' }
  | { state: 'failed'; sentence: string }
  | { state: 'empty'; sentence: string }
  | ({ state: 'ready' } & Ready);

type ApplicationsInput = Pick<GrantsPageData, 'applications' | 'reads'>;

function applicationsNotReady(input: ApplicationsInput): FaceModel<never> | null {
  const read = input.reads.applications;
  if (read.state === 'loading') return { state: 'loading' };
  if (read.state === 'failed') {
    return { state: 'failed', sentence: 'Could not load your applications.' };
  }
  return null;
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

// ── Deadlines ────────────────────────────────────────────────────────────────

export interface DeadlineRow {
  applicationId: string;
  title: string;
  funder: string;
  /** "12 days left", "Due today" or "3 days overdue". */
  label: string;
  late: boolean;
}

export interface MilestoneRow {
  id: string;
  applicationId: string;
  title: string;
  applicationTitle: string;
  label: string;
  late: boolean;
}

export interface DeadlinesReady {
  /** Days to the nearest deadline, or days past it when that one is late. */
  figure: FaceFigure;
  /** Names the nearest deadline. */
  line: string;
  /** The nearest deadline is late on work already started. */
  needsPerson: boolean;
  /** Nearest first. Empty at 1x1, where the line names the nearest. */
  rows: DeadlineRow[];
  /** Deadlines the face does not name. The card opens the full list. */
  hiddenCount: number;
  /** Tall and large: open applications with no deadline on record, said once. */
  note: string | null;
  /** Large only: open milestones on grants still alive, nearest first. */
  milestones: MilestoneRow[];
  /** Large only, when the milestones could not load. */
  milestonesNote: string | null;
}

export type DeadlinesFace = FaceModel<DeadlinesReady>;

type DeadlinesInput = Pick<GrantsPageData, 'applications' | 'milestones' | 'reads'>;

/** How many deadlines each size names. 1x1 names the nearest in its line instead. */
const DEADLINE_ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 2, tall: 4, large: 5 };
const MILESTONE_ROWS = 3;
const OPEN_MILESTONE = new Set(['pending', 'in_progress']);

interface Due {
  row: EnrichedApplicationRow;
  deadline: ResolvedDeadline;
}

/**
 * Open applications not yet submitted: a submitted one owes nothing, and a window that
 * closed before work started is history, not a deadline (see deadlineModel.ts).
 */
function dueApplications(applications: EnrichedApplicationRow[], now: Date) {
  const unsubmitted = applications.filter(
    (row) => isOpenStatus(row.status) && trailStageIndex(row) < 4,
  );
  const resolved: Due[] = unsubmitted.map((row) => ({
    row,
    deadline: resolveApplicationDeadline(row, now),
  }));
  const due = resolved
    .filter(({ deadline }) => !deadline.none && !deadline.windowClosed)
    .sort(
      (a, b) =>
        (a.deadline.days ?? 0) - (b.deadline.days ?? 0) ||
        applicationTitle(a.row).localeCompare(applicationTitle(b.row)),
    );
  const undated = resolved.filter(({ deadline }) => deadline.none).length;
  return { due, undated, open: unsubmitted.length };
}

function emptySentence(open: number, undated: number): string {
  if (open === 0) return 'No open applications yet.';
  if (undated === open) return 'No open application has a deadline on record.';
  return 'No deadline ahead on any open application.';
}

function headline({ row, deadline }: Due): Pick<DeadlinesReady, 'figure' | 'line' | 'needsPerson'> {
  const title = applicationTitle(row);
  const days = deadline.days ?? 0;
  if (deadline.late) {
    const past = Math.abs(days);
    return {
      figure: { value: past, unit: plural(past, 'day late', 'days late') },
      line: `${title} is past its date.`,
      needsPerson: true,
    };
  }
  return {
    figure: { value: days, unit: plural(days, 'day', 'days') },
    line: days === 0 ? `${title} is due today.` : `${title} is due next.`,
    needsPerson: false,
  };
}

function toRow({ row, deadline }: Due): DeadlineRow {
  return {
    applicationId: row.id,
    title: applicationTitle(row),
    funder: applicationFunder(row),
    label: deadline.label,
    late: deadline.late,
  };
}

interface OpenMilestoneEntry {
  id: string;
  applicationId: string;
  title: string;
  applicationTitle: string;
  label: string;
  overdue: boolean;
  days: number;
  date: string | null;
}

/** Pending or in-progress milestones with a date, on grants that were not declined. */
function openMilestonesForDeadlines(input: DeadlinesInput, now: Date): OpenMilestoneEntry[] {
  const alive = new Map(
    input.applications
      .filter((row) => toDisplayStatus(row.status).key !== 'declined')
      .map((row) => [row.id, applicationTitle(row)]),
  );
  return input.milestones
    .flatMap((milestone) => {
      const grant = alive.get(milestone.application_id);
      const countdown = deadlineCountdown(milestone.due_date, now);
      if (!grant || !OPEN_MILESTONE.has(milestone.status) || countdown.none) return [];
      return [
        {
          id: milestone.id,
          applicationId: milestone.application_id,
          title: milestone.title,
          applicationTitle: grant,
          label: countdown.label,
          overdue: countdown.overdue,
          days: countdown.days ?? 0,
          date: isoDateOf(milestone.due_date),
        },
      ];
    })
    .sort((a, b) => a.days - b.days);
}

function milestoneRows(input: DeadlinesInput, now: Date): MilestoneRow[] {
  return openMilestonesForDeadlines(input, now)
    .slice(0, MILESTONE_ROWS)
    .map(({ id, applicationId, title, applicationTitle: grant, label, overdue }) => ({
      id,
      applicationId,
      title,
      applicationTitle: grant,
      label,
      late: overdue,
    }));
}

/** The Deadlines face: days to the nearest deadline, then more of the list as it grows. */
export function deadlinesFace(
  input: DeadlinesInput,
  size: FaceSize,
  now: Date = new Date(),
): DeadlinesFace {
  const notReady = applicationsNotReady(input);
  if (notReady) return notReady;
  const { due, undated, open } = dueApplications(input.applications, now);
  if (due.length === 0) return { state: 'empty', sentence: emptySentence(open, undated) };
  const rows = due.slice(0, DEADLINE_ROWS[size]).map(toRow);
  const large = size === 'large';
  const noted = (size === 'tall' || large) && undated > 0;
  return {
    state: 'ready',
    ...headline(due[0]),
    rows,
    hiddenCount: due.length - Math.max(rows.length, 1),
    note: noted
      ? `${undated} open ${plural(undated, 'application has', 'applications have')} no deadline on record.`
      : null,
    milestones: large ? milestoneRows(input, now) : [],
    milestonesNote:
      large && input.reads.milestones.state === 'failed' ? 'Milestones could not load.' : null,
  };
}

// ── Waiting for sign-off ─────────────────────────────────────────────────────

export interface ApprovalsReady {
  /** Drafts waiting for sign-off. Zero is a real answer and shows as one. */
  figure: FaceFigure;
  line: string;
  /** Drafts are waiting and this viewer may sign them off. */
  needsPerson: boolean;
  /** The viewer may read the drafts but not sign them off. The line names who can. */
  viewOnly: boolean;
}

export type ApprovalsFace = FaceModel<ApprovalsReady>;

/** The rule `ApprovalsLens` applies, lifted so the face and its pop-up always agree. */
function awaitingSignOff(row: EnrichedApplicationRow): boolean {
  const drafted = typeof row.phil_drafted_at === 'string' && row.phil_drafted_at.length > 0;
  const approved = typeof row.approved_at === 'string' && row.approved_at.length > 0;
  return drafted && !approved;
}

/** The "Waiting for sign-off" face. One fact, so it only ever draws at 1x1. */
export function approvalsFace(
  input: Pick<GrantsPageData, 'applications' | 'reads' | 'viewer'>,
): ApprovalsFace {
  const notReady = applicationsNotReady(input);
  if (notReady) return notReady;
  const waiting = input.applications
    .filter(awaitingSignOff)
    .sort((a, b) => (a.phil_drafted_at ?? '').localeCompare(b.phil_drafted_at ?? ''));
  const count = waiting.length;
  const figure = { value: count, unit: plural(count, 'draft', 'drafts') };
  const viewOnly = !input.viewer.canSignOff;
  if (count === 0) {
    return {
      state: 'ready',
      figure,
      line: 'Nothing is waiting for sign-off.',
      needsPerson: false,
      viewOnly,
    };
  }
  if (viewOnly) {
    const line = plural(
      count,
      'Leadership signs this off. You can read it.',
      'Leadership signs these off. You can read them.',
    );
    return { state: 'ready', figure, line, needsPerson: false, viewOnly };
  }
  const oldest = applicationTitle(waiting[0]);
  const line = count === 1 ? `${oldest} is ready to review.` : `${oldest} has waited longest.`;
  return { state: 'ready', figure, line, needsPerson: true, viewOnly };
}

const WEEKDAY_FMT = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  timeZone: 'UTC',
});

function isoDateOf(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const due = new Date(raw.trim());
  return Number.isNaN(due.getTime()) ? null : due.toISOString().slice(0, 10);
}

function buildWeekStrip(countsByDate: Map<string, number>, now: Date): CalendarModel['week'] {
  const week: CalendarModel['week'][number][] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const day = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset),
    );
    const date = day.toISOString().slice(0, 10);
    week.push({
      date,
      weekday: WEEKDAY_FMT.format(day),
      day: day.getUTCDate(),
      count: countsByDate.get(date) ?? 0,
      today: offset === 0,
    });
  }
  return week;
}

/** Stencil calendar model for the Deadlines card (7-day week strip + sorted dated entries). */
export function deadlinesCalendarModel(
  input: DeadlinesInput,
  view: StencilView,
  now: Date = new Date(),
): CalendarModel {
  const todayIso = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    .toISOString()
    .slice(0, 10);
  if (applicationsNotReady(input)) {
    return {
      week: buildWeekStrip(new Map(), now),
      entries: [],
      zeroLine: 'No open deadlines ahead.',
    };
  }
  const { due } = dueApplications(input.applications, now);
  const openMilestones =
    input.reads.milestones.state === 'failed' ? [] : openMilestonesForDeadlines(input, now);

  const countsByDate = new Map<string, number>();
  const dueWithDates = due.map(({ row, deadline }) => {
    const date = isoDateOf(row.reminder_date ?? row.grant_opportunity?.deadline) ?? todayIso;
    countsByDate.set(date, (countsByDate.get(date) ?? 0) + 1);
    return { row, deadline, date };
  });
  for (const item of openMilestones) {
    const date = item.date ?? todayIso;
    countsByDate.set(date, (countsByDate.get(date) ?? 0) + 1);
  }
  const week = buildWeekStrip(countsByDate, now);
  if (view.visibility === 'summary') {
    return { week, entries: [], zeroLine: 'No open deadlines ahead.' };
  }
  const combined = [
    ...dueWithDates.map(({ row, deadline, date }) => ({
      id: row.id,
      title: applicationTitle(row),
      detail: applicationFunder(row),
      date,
      when: deadline.label,
      sortDays: deadline.days ?? 0,
    })),
    ...openMilestones.map((m) => ({
      id: `ms-${m.id}`,
      title: m.title,
      detail: m.applicationTitle,
      date: m.date ?? todayIso,
      when: m.label,
      sortDays: m.days,
    })),
  ].sort((a, b) => a.sortDays - b.sortDays || a.title.localeCompare(b.title));

  return {
    week,
    entries: combined.map(({ sortDays: _days, ...entry }) => entry),
    zeroLine: 'No open deadlines ahead.',
    action: { label: 'See all deadlines' },
  };
}
