/**
 * "Waiting on you, everywhere" (`waiting`, 2x1 to 4x2). Pure. First pass (README.md, open
 * question 2): the Phil drafts this viewer may act on and the open tasks a teammate gave
 * them, ranked by `deriveNeedsYouItems`, the rule Phil's resting brief uses. Work waiting
 * inside each page (gifts to code, charges to confirm) has no read Home can make without
 * loading that page, so it is not counted, and the line and a note say what is.
 */
import { isOpenMemberTask, type NonprofitMemberTaskRow } from '@api';
import type { AgentTaskRecord } from '@features/agent-tasks';
import { deriveNeedsYouItems } from '@lib/needsYou';
import type { FaceFigure, FaceModel, FaceSize } from '../../data/HomePageDataProvider';
import type { HomePageData } from '../../data/HomePageDataProvider';

export interface WaitingRow {
  /** `approval-<record id>` or `teammate-<task id>`, as the ranking names it. */
  id: string;
  title: string;
  kind: 'approval' | 'task';
  /** The tab a draft acts on, null for a teammate's task. The component names it. */
  tab: string | null;
  since: string | null;
}

export interface WaitingReady {
  /** Everything waiting on this viewer. Zero is a real answer and shows as one. */
  figure: FaceFigure;
  /** What the number counts, by kind, in words and as counts. */
  line: string;
  counts: { drafts: number; tasks: number };
  needsPerson: boolean;
  /** "Oldest has waited 6 days", or null when nothing waits with a date. */
  oldest: string | null;
  /** The count per tab, largest first: the bar and its legend. */
  split: Array<{ tab: string | null; count: number }>;
  rows: WaitingRow[];
  /** Items the face does not name. The card opens the full list. */
  hiddenCount: number;
  /** Tall and large: what the face does not count, one sentence each. */
  notes: string[];
}

export type WaitingFace = FaceModel<WaitingReady>;
export type WaitingInput = Pick<HomePageData, 'ledger' | 'myTasks' | 'reads'>;

export type WaitingQueue =
  | { state: 'loading' }
  | { state: 'failed'; sentence: string }
  | {
      state: 'ready';
      rows: WaitingRow[];
      counts: { drafts: number; tasks: number };
      others: number;
    };

/** How many rows each size names. The card is 2x1 at least, so 1x1 and tall are guards. */
const ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 1, tall: 3, large: 3 };
const DAY_MS = 86_400_000;
const NOT_COUNTED = 'Work waiting inside each page, like gifts to code, is not counted here yet.';
const plural = (count: number, one: string, many: string): string => (count === 1 ? one : many);
const failed = (what: string): { state: 'failed'; sentence: string } => ({
  state: 'failed',
  sentence: `Could not load ${what}.`,
});

function notReady({ reads }: WaitingInput): Exclude<WaitingQueue, { state: 'ready' }> | null {
  const [ledger, tasks] = [reads.ledger.state, reads.myTasks.state];
  if (ledger === 'failed' && tasks === 'failed') return failed('what is waiting on you');
  if (ledger === 'failed') return failed('the Phil drafts for you');
  if (tasks === 'failed') return failed('the tasks given to you');
  return ledger === 'loading' || tasks === 'loading' ? { state: 'loading' } : null;
}

function rankRows(drafts: AgentTaskRecord[], tasks: NonprofitMemberTaskRow[]): WaitingRow[] {
  const where = new Map<string, Pick<WaitingRow, 'tab' | 'since'>>();
  drafts.forEach((r) =>
    where.set(`approval-${r.id}`, { tab: r.workspaceTabId, since: r.createdAt }),
  );
  tasks.forEach((t) => where.set(`teammate-${t.id}`, { tab: null, since: t.created_at }));
  const ranked = deriveNeedsYouItems({
    philTasks: [],
    suggestedEdits: [],
    deadlines: [],
    approvals: drafts.map((r) => ({ ...brief(r.id, r.title, r.createdAt), routedToViewer: false })),
    teammateTasks: tasks.map((t) => brief(t.id, t.title?.trim() || 'Assigned task', t.created_at)),
  });
  return ranked.map((item): WaitingRow => ({
    id: item.id,
    title: item.title,
    kind: item.source === 'approval' ? 'approval' : 'task',
    tab: where.get(item.id)?.tab ?? null,
    since: where.get(item.id)?.since ?? null,
  }));
}

function brief(id: string, title: string, createdAt: string | null) {
  return { id, title, subtitle: null, createdAt };
}

function splitOf(rows: readonly WaitingRow[]): WaitingReady['split'] {
  const counts = new Map<string | null, number>();
  for (const row of rows) counts.set(row.tab, (counts.get(row.tab) ?? 0) + 1);
  return [...counts]
    .map(([tab, count]) => ({ tab, count }))
    .sort((a, b) => b.count - a.count || (a.tab ?? '~').localeCompare(b.tab ?? '~'));
}

function oldestLabel(rows: readonly WaitingRow[], now: Date): string | null {
  const times = rows.map((row) => Date.parse(row.since ?? '')).filter(Number.isFinite);
  if (times.length === 0) return null;
  const days = Math.floor((now.getTime() - Math.min(...times)) / DAY_MS);
  return days < 1
    ? 'The oldest came in today'
    : `Oldest has waited ${days} ${plural(days, 'day', 'days')}`;
}

function lineFor(drafts: number, tasks: number): string {
  const said = [
    drafts > 0 ? `${drafts} Phil ${plural(drafts, 'draft', 'drafts')} to decide` : '',
    tasks > 0 ? `${tasks} ${plural(tasks, 'task from a teammate', 'tasks from teammates')}` : '',
  ].filter(Boolean);
  return said.length > 0 ? said.join(' · ') : 'Nothing is waiting on you.';
}

/** Un-truncated ranked waiting queue for stencil hooks (`ActionsStencil` budgets rows). */
export function waitingQueue(input: WaitingInput): WaitingQueue {
  const blocked = notReady(input);
  if (blocked) return blocked;
  // Drafts this viewer may decide, or ask for again when one can no longer run.
  const drafts = input.ledger.approvals.filter((r) => r.canDecide || r.canRedraft);
  const tasks = input.myTasks.filter(isOpenMemberTask);
  return {
    state: 'ready',
    rows: rankRows(drafts, tasks),
    counts: { drafts: drafts.length, tasks: tasks.length },
    others: input.ledger.approvals.length - drafts.length,
  };
}

/** The `waiting` face at a size. `now` dates the oldest item. */
export function waitingFace(input: WaitingInput, size: FaceSize, now = new Date()): WaitingFace {
  const queue = waitingQueue(input);
  if (queue.state !== 'ready') return queue;
  const { rows, counts, others } = queue;
  const shown = rows.slice(0, ROWS[size]);
  const notes = [NOT_COUNTED];
  if (others > 0) {
    const them = `${others} Phil ${plural(others, 'draft', 'drafts')}`;
    notes.push(`Leadership decides ${them}. You can read ${plural(others, 'it', 'them')}.`);
  }
  return {
    state: 'ready',
    figure: { value: rows.length, unit: plural(rows.length, 'thing', 'things') },
    line: lineFor(counts.drafts, counts.tasks),
    counts,
    needsPerson: rows.length > 0,
    oldest: oldestLabel(rows, now),
    split: splitOf(rows),
    rows: shown,
    hiddenCount: rows.length - shown.length,
    notes: size === 'tall' || size === 'large' ? notes : [],
  };
}
