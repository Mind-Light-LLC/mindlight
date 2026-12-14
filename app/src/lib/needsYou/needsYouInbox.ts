/**
 * Pure merge + rank of the "Needs you" inbox sources into a single ranked list.
 *
 * The inbox composes what already needs the viewer's attention. In Slice A the
 * sources are the viewer's open `phil_tasks`, Phil-suggested ledger edits, and
 * deadlines. Slice B adds a teammate-posted-task source (`source: 'teammate'`).
 *
 * Ranking is deterministic: items sort first by a stable source priority
 * (approvals first, then deadlines, then teammate-posted work, then Phil tasks,
 * then suggested edits), then by the item's own urgency/recency signal within
 * that band, then by id.
 * It never reads tier, payment, or partnership signals (score-integrity rule).
 */

import { isRoutedToViewer } from '@lib/approvalRoute';

export type NeedsYouSource = 'approval' | 'phil_task' | 'suggested_edit' | 'deadline' | 'teammate';

export interface NeedsYouItem {
  id: string;
  source: NeedsYouSource;
  title: string;
  subtitle: string | null;
  /** Tab to open when the item is activated; null when there is no deep link. */
  targetTab: string | null;
  /** Deterministic intra-band rank key; smaller sorts first. */
  sortKey: number;
  /**
   * Approvals only: this item's `approval_route` names THIS viewer.
   *
   * Undefined for every other source, and false for an approval that is routed
   * elsewhere or to nobody. A surface may say "your" ONLY where this is true.
   */
  routedToViewer?: boolean;
}

/** A viewer-open Phil task (subset of `phil_tasks` the inbox needs). */
export interface PhilTaskInboxRow {
  id: string;
  title: string | null;
  status: string | null;
  updated_at: string | null;
}

/** A Phil-suggested ledger edit awaiting the viewer's review. */
export interface SuggestedEditItem {
  id: string;
  title: string;
  subtitle: string | null;
  createdAt: string | null;
}

/** A dated obligation (grant/report) surfaced to the viewer. */
export interface DeadlineItem {
  id: string;
  title: string;
  /** ISO date the obligation is due. */
  dueAt: string | null;
  targetTab: string | null;
}

/** A task a teammate posted to the viewer (subset of `nonprofit_member_tasks`). */
export interface TeammateTaskItem {
  id: string;
  title: string;
  subtitle: string | null;
  createdAt: string | null;
}

/** A Phil-drafted action awaiting the viewer's approval (subset of `phil_work_items`). */
export interface PhilApprovalInboxRow {
  id: string;
  title: string;
  subtitle: string | null;
  createdAt: string | null;
  /**
   * True only when `approval_route` names THIS viewer's team membership.
   *
   * False covers two different situations and deliberately does not
   * distinguish them here: the item is routed to someone else, or it is routed
   * to nobody. Neither licenses the word "your", which is the only distinction
   * the surface needs. 50 of 59 production rows are unrouted.
   */
  routedToViewer: boolean;
}

/** A raw `pending_approval` row as the work-item reads return it. */
export interface RawPhilWorkItemRow {
  id?: string | null;
  title?: string | null;
  description?: string | null;
  created_at?: string | null;
  /** JSONB; read only through `@lib/approvalRoute`, never destructured inline. */
  approval_route?: unknown;
}

/**
 * A work item staged straight from a verb carries the verb as its title
 * ("Event create") and a placeholder as its description ("Stage event-create for
 * approval"). Both reached Phil's resting panel verbatim on 2026-10-09. Titles
 * written in prose pass through untouched; only the `<noun> <verb>` shape is
 * rewritten, and only for the verbs named here.
 */
const ACTION_TITLE = /^([a-z][a-z _-]*?)[ _-](create|update|delete|archive|send)$/i;
const MACHINE_SUBTITLE = /^stage [a-z0-9_-]+ for approval\.?$/i;

const VERB_PHRASE: Record<string, (noun: string) => string> = {
  create: (noun) => `New ${noun} drafted`,
  update: (noun) => `Changes to ${noun} drafted`,
  delete: (noun) => `Removal of ${noun} drafted`,
  archive: (noun) => `Archive of ${noun} drafted`,
  send: (noun) => `${noun[0].toUpperCase()}${noun.slice(1)} ready to send`,
};

function humanizeActionTitle(title: string): string {
  const match = ACTION_TITLE.exec(title);
  if (!match) return title;
  const noun = match[1].replace(/[_-]/g, ' ').trim().toLowerCase();
  const phrase = VERB_PHRASE[match[2].toLowerCase()];
  return noun.length > 0 && phrase ? phrase(noun) : title;
}

/**
 * Narrow one raw `phil_work_items` row to the approval item the inbox ranks.
 *
 * The subtitle is the description's FIRST line, which is the contract the Edge
 * `workItemBridge` writes to: a Phil-authored chat proposal leads its description with
 * Phil's own intent, then the record it would touch, then the ask it came from. So the
 * inbox shows what Phil means to do without unfolding the rest. A row with no usable id
 * returns null and is dropped by the caller rather than rendered blank.
 */
export function toPhilApprovalInboxRow(
  row: RawPhilWorkItemRow,
  viewerTeamMemberId: string | null = null,
): PhilApprovalInboxRow | null {
  const id = row.id?.trim() ?? '';
  if (id.length === 0) return null;
  const firstLine = (row.description ?? '').split('\n')[0]?.trim() ?? '';
  return {
    id,
    title: humanizeActionTitle(row.title?.trim() || 'Phil action'),
    subtitle: firstLine.length > 0 && !MACHINE_SUBTITLE.test(firstLine) ? firstLine : null,
    createdAt: row.created_at ?? null,
    // Defaults to false when the caller does not resolve the viewer, so an
    // un-updated call site claims nothing rather than claiming everything.
    routedToViewer: isRoutedToViewer(row.approval_route, viewerTeamMemberId),
  };
}

export interface DeriveNeedsYouItemsInput {
  philTasks: PhilTaskInboxRow[];
  suggestedEdits: SuggestedEditItem[];
  deadlines: DeadlineItem[];
  /** Slice B teammate-posted tasks; optional so Slice A callers can omit it. */
  teammateTasks?: TeammateTaskItem[];
  /** Phil-drafted actions awaiting the viewer's approval; optional. */
  approvals?: PhilApprovalInboxRow[];
}

/**
 * Stable source priority. Deadlines surface first (time-bound), then teammate-
 * posted work, then Phil tasks, then suggested edits. This ordering is a product
 * judgment, not a tier/payment signal.
 */
const SOURCE_PRIORITY: Record<NeedsYouSource, number> = {
  // Phil-drafted actions blocking on the viewer surface first; they gate Phil.
  approval: 0,
  deadline: 1,
  teammate: 2,
  phil_task: 3,
  suggested_edit: 4,
};

/** Soonest-due-first key; non-parseable / missing values rank last within their band. */
function dueKey(value: string | null): number {
  if (!value) return Number.MAX_SAFE_INTEGER;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms;
}

/** Most-recent-first key; non-parseable / missing values rank last within their band. */
function recencyKey(value: string | null): number {
  if (!value) return Number.MAX_SAFE_INTEGER;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? Number.MAX_SAFE_INTEGER : -ms;
}

/**
 * Rank offset that floats approvals routed to the viewer above unrouted ones.
 * Larger than any real epoch-millisecond magnitude, so the two groups can never
 * interleave however old a row is.
 */
const ROUTED_RANK_OFFSET = 1e15;

/** Open statuses an unresolved Phil task can carry (closed states are filtered out). */
const CLOSED_TASK_STATUSES = new Set(['executed', 'completed', 'rejected', 'cancelled']);

export function deriveNeedsYouItems(input: DeriveNeedsYouItemsInput): NeedsYouItem[] {
  const { philTasks, suggestedEdits, deadlines, teammateTasks = [], approvals = [] } = input;
  const items: NeedsYouItem[] = [];

  // Phil-drafted actions awaiting approval: most recently drafted first. The id
  // is prefixed (`approval-<id>`) so the renderer can recover the work-item id.
  // Within the approval band, the ones actually routed to this viewer come
  // first. `recencyKey` is negative-epoch (most recent first), so subtracting a
  // large constant keeps routed items ahead of every unrouted one while
  // preserving recency order inside each group. It is a rank offset, not a
  // timestamp, and nothing reads it as one.
  for (const approval of approvals) {
    items.push({
      id: `approval-${approval.id}`,
      source: 'approval',
      title: approval.title,
      subtitle: approval.subtitle,
      targetTab: null,
      sortKey: recencyKey(approval.createdAt) - (approval.routedToViewer ? ROUTED_RANK_OFFSET : 0),
      routedToViewer: approval.routedToViewer,
    });
  }

  // Deadlines: soonest due first within the band.
  for (const deadline of deadlines) {
    items.push({
      id: `deadline-${deadline.id}`,
      source: 'deadline',
      title: deadline.title,
      subtitle: deadline.dueAt,
      targetTab: deadline.targetTab,
      sortKey: dueKey(deadline.dueAt),
    });
  }

  // Teammate-posted tasks: most recent first within the band.
  for (const task of teammateTasks) {
    items.push({
      id: `teammate-${task.id}`,
      source: 'teammate',
      title: task.title,
      subtitle: task.subtitle,
      targetTab: null,
      sortKey: recencyKey(task.createdAt),
    });
  }

  // Open Phil tasks: most recently touched first within the band.
  for (const task of philTasks) {
    if (task.status && CLOSED_TASK_STATUSES.has(task.status)) continue;
    items.push({
      id: `phil_task-${task.id}`,
      source: 'phil_task',
      title: task.title?.trim() || 'Active task',
      subtitle: null,
      targetTab: 'phil',
      sortKey: recencyKey(task.updated_at),
    });
  }

  // Suggested edits: most recent first within the band.
  for (const edit of suggestedEdits) {
    items.push({
      id: `suggested_edit-${edit.id}`,
      source: 'suggested_edit',
      title: edit.title,
      subtitle: edit.subtitle,
      targetTab: 'phil',
      sortKey: recencyKey(edit.createdAt),
    });
  }

  return items.sort(
    (a, b) =>
      SOURCE_PRIORITY[a.source] - SOURCE_PRIORITY[b.source] ||
      a.sortKey - b.sortKey ||
      a.id.localeCompare(b.id),
  );
}
