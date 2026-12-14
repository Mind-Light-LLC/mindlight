/**
 * The Saved matches face (pages.md `matches`: 1x1 to 2x2, default 1x1; GR-01, GR-02).
 * Nothing records which matches a person has seen, so it counts every saved one and is
 * labeled so (questions.md, Grants 5). It counts with `applicationsInLens` on the lens's own
 * matches view, exactly the rows its pop-up lists. Pure.
 */
import type { ActionsModel, StencilStatus, StencilView } from '@features/widgets';
import {
  APPLICATIONS_LENS_VIEWS,
  applicationsInLens,
} from '../../../workspace-v2/portfolio/applicationsLensViews';
import type { EnrichedApplicationRow } from '../../../workspace-v2/portfolio/applicationDisplay';
import {
  applicationFunder,
  applicationTitle,
  eligibilitySummary,
} from '../../../workspace-v2/portfolio/applicationDisplay';
import {
  resolveApplicationDeadline,
  type ResolvedDeadline,
} from '../../../workspace-v2/portfolio/deadlineModel';
import { applicationsNotReady, moreInFullList, plural } from './pipelineModel';
import type { ApplicationsInput as Input } from './pipelineModel';
import type { FaceFigure, FaceModel, FaceRow, FaceSize } from './pipelineModel';

export interface MatchesReady {
  figure: FaceFigure;
  line: string;
  /** Saved matches with a date still ahead, nearest first, and the rest once some are named. */
  rows: FaceRow[];
  more: string | null;
  /** Tall and large: what the record does not hold, in one sentence. */
  note: string | null;
}

export type MatchesFace = FaceModel<MatchesReady>;

export const MATCHES_NOT_HELD =
  'Which matches you have seen is not recorded, so this counts every saved one.';

const MATCH_ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 2, tall: 4, large: 4 };

type Dated = { row: EnrichedApplicationRow; deadline: ResolvedDeadline };

function firstDue(ahead: Dated[]): string {
  const [first] = ahead;
  if (!first) return 'No saved match has a deadline ahead.';
  const title = applicationTitle(first.row);
  const days = first.deadline.days ?? 0;
  if (first.deadline.late) return `${title} is past its date.`;
  if (days === 0) return `${title} is due today.`;
  return `${title} is due first, in ${days} ${plural(days, 'day', 'days')}.`;
}

function toRow({ row, deadline }: Dated): FaceRow {
  return {
    applicationId: row.id,
    title: applicationTitle(row),
    // Why it fits, when the match recorded a reason; else who funds it.
    meta: eligibilitySummary(row) ?? applicationFunder(row),
    when: deadline.label,
    late: deadline.late,
  };
}

/** How many are saved, the one due first, then more of the list as the card grows. */
export function matchesFace(input: Input, size: FaceSize, now = new Date()): MatchesFace {
  const notReady = applicationsNotReady(input);
  if (notReady) return notReady;
  const saved = applicationsInLens(input.applications, APPLICATIONS_LENS_VIEWS.matches, now);
  if (saved.length === 0) return { state: 'empty', sentence: 'No saved matches yet.' };
  // The lens's order, nearest date first. A window that closed before anyone started is
  // history, so the face names only dates still ahead and counts the rest as more.
  const ahead = saved
    .map((row) => ({ row, deadline: resolveApplicationDeadline(row, now) }))
    .filter(({ deadline }) => !deadline.none && !deadline.windowClosed);
  const rows = ahead.slice(0, MATCH_ROWS[size]).map(toRow);
  return {
    state: 'ready',
    figure: { value: saved.length, unit: plural(saved.length, 'match', 'matches') },
    line: firstDue(ahead),
    rows,
    more: rows.length > 0 ? moreInFullList(saved.length - rows.length) : null,
    note: size === 'tall' || size === 'large' ? MATCHES_NOT_HELD : null,
  };
}

function matchStatus(deadline: ResolvedDeadline): StencilStatus | undefined {
  if (deadline.late) return { label: deadline.label, tone: 'danger' };
  if (!deadline.none && !deadline.windowClosed && (deadline.days ?? 99) <= 7) {
    return { label: deadline.label, tone: 'warn' };
  }
  if (!deadline.none) return { label: deadline.label, tone: 'quiet' };
  return undefined;
}

/** Stencil model for Saved matches: count + upcoming matches (empty items at summary). */
export function matchesActionsModel(
  input: Input,
  view: StencilView,
  now = new Date(),
): ActionsModel {
  const notReady = applicationsNotReady(input);
  if (notReady) {
    return { total: 0, unit: 'matches', items: [], zeroLine: 'No saved matches right now.' };
  }
  const saved = applicationsInLens(input.applications, APPLICATIONS_LENS_VIEWS.matches, now);
  if (saved.length === 0) {
    return { total: 0, unit: 'matches', items: [], zeroLine: 'No saved matches right now.' };
  }
  const unit = plural(saved.length, 'match', 'matches');
  if (view.visibility === 'summary') {
    return { total: saved.length, unit, items: [], zeroLine: 'No saved matches right now.' };
  }
  const dated = saved.map((row) => ({ row, deadline: resolveApplicationDeadline(row, now) }));
  const ahead = dated.filter(({ deadline }) => !deadline.none && !deadline.windowClosed);
  const listed = ahead.length > 0 ? ahead : dated;
  return {
    total: saved.length,
    unit,
    items: listed.slice(0, 6).map(({ row, deadline }) => ({
      id: row.id,
      title: applicationTitle(row),
      detail: eligibilitySummary(row) ?? applicationFunder(row),
      status: matchStatus(deadline),
    })),
    zeroLine: 'No saved matches right now.',
    action: { label: 'Review all matches' },
  };
}
