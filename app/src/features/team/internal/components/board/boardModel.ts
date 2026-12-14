import type { BoardTaskRow, BoardWorkItemRow } from '@api';
import {
  canDecideRoutedWork,
  effectiveOperatorRole,
  OPERATOR_ROLE_COPY,
  type OperatorRole,
} from '@lib/operatorRole';
import { ROUTED_CAPABILITIES, type TeamRosterRow } from '../routing/routingModel';

/**
 * The Board's pure model (T409). A stage view over two tables, where only
 * "Waiting for approval" is gated: a card waits on the person its route names
 * until the window passes, then on any approver-tier member. Every rule here
 * mirrors one the server holds (`philNamedApprover.ts` and the
 * `phil_work_items_update` policy); the client only decides what to show and
 * which button to enable, never whether a decision counts.
 */

export type BoardStage = 'open' | 'in_progress' | 'waiting' | 'done';

export const BOARD_STAGES: readonly { id: BoardStage; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'waiting', label: 'Waiting for approval' },
  { id: 'done', label: 'Done' },
];

export type BoardFilter = 'everyone' | 'mine' | 'waiting_on_me';

export const BOARD_FILTERS: readonly { id: BoardFilter; label: string }[] = [
  { id: 'everyone', label: 'Everyone' },
  { id: 'mine', label: 'Mine' },
  { id: 'waiting_on_me', label: 'Waiting on me' },
];

/** The viewer, as the roster knows them. */
export interface BoardViewer {
  userId: string | null;
  teamMemberId: string | null;
  role: OperatorRole | null;
  /** Approver, admin, or owner on the org's team. */
  canDecide: boolean;
}

/** Who a waiting card waits on right now. */
export type WaitingOn =
  | { kind: 'named'; teamMemberId: string; name: string; until: string | null }
  | { kind: 'escalated'; teamMemberId: string; name: string; since: string }
  | { kind: 'unrouted' };

/**
 * Whether the viewer may press Approve / Send back on this card. A refusal
 * says why: below the floor (the card explains it), or named elsewhere (the
 * waiting line already says who).
 */
export type DecisionState =
  | { allowed: true; outOfRoute: boolean }
  | { allowed: false; why: 'below_floor' | 'named_elsewhere'; reason: string };

export interface BoardCard {
  id: string;
  kind: 'task' | 'work_item';
  sourceId: string;
  stage: BoardStage;
  title: string;
  detail: string | null;
  /** Human label of the routed capability, when the card carries one. */
  capability: string | null;
  /** Closed-but-not-done rows keep their word on the card. */
  outcome: 'cancelled' | 'sent_back' | null;
  personName: string | null;
  dueDate: string | null;
  priority: string;
  createdAt: string;
  isMine: boolean;
  waitingOn: WaitingOn | null;
  decision: DecisionState | null;
  /** Task stage moves the viewer may make from here. */
  moves: readonly { to: BoardStage; label: string }[];
  entityVersion: number | null;
  observedClock: number | null;
}

const displayName = (m: TeamRosterRow): string =>
  m.profiles?.full_name || m.full_name || 'Unnamed teammate';

const nameOfMember = (team: TeamRosterRow[], teamMemberId: string): string => {
  const row = team.find((m) => m.id === teamMemberId);
  return row ? displayName(row) : 'a named approver';
};

const nameOfProfile = (team: TeamRosterRow[], profileId: string | null): string | null => {
  if (!profileId) return null;
  const row = team.find((m) => m.profile_id === profileId);
  return row ? displayName(row) : null;
};

const asString = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value : null;

const capabilityLabel = (key: string | null): string | null => {
  if (!key) return null;
  const known = ROUTED_CAPABILITIES.find((c) => c.key === key);
  return known ? known.what : key.replace(/[._]/g, ' ');
};

export function viewerFromTeam(
  team: TeamRosterRow[],
  userId: string | null | undefined,
): BoardViewer {
  if (!userId) return { userId: null, teamMemberId: null, role: null, canDecide: false };
  const row = team.find((m) => m.profile_id === userId && m.status === 'active');
  if (!row) return { userId, teamMemberId: null, role: null, canDecide: false };
  const role = effectiveOperatorRole(row);
  return { userId, teamMemberId: row.id, role, canDecide: canDecideRoutedWork(role) };
}

const TASK_MOVES: Record<string, readonly { to: BoardStage; label: string }[]> = {
  open: [{ to: 'in_progress', label: 'Start' }],
  in_progress: [
    { to: 'done', label: 'Mark done' },
    { to: 'open', label: 'Back to open' },
  ],
  done: [{ to: 'open', label: 'Reopen' }],
};

const taskStage = (status: string): BoardStage => {
  if (status === 'in_progress') return 'in_progress';
  if (status === 'pending_approval') return 'waiting';
  if (status === 'done' || status === 'cancelled') return 'done';
  return 'open';
};

const workItemStage = (status: string): BoardStage => {
  if (status === 'pending_approval') return 'waiting';
  if (status === 'approved' || status === 'executing') return 'in_progress';
  return 'done';
};

export const shortDate = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

/**
 * The server's rule, read the same way the client can: named until the window
 * passes, then any approver-tier member, and unrouted rows on the tier alone.
 */
export function waitingOnFor(item: BoardWorkItemRow, team: TeamRosterRow[], now: Date): WaitingOn {
  const named = asString(item.approval_route?.approverTeamMemberId);
  if (!named) return { kind: 'unrouted' };
  const name = nameOfMember(team, named);
  const until = item.escalation_at;
  if (until && now.getTime() >= new Date(until).getTime()) {
    return { kind: 'escalated', teamMemberId: named, name, since: until };
  }
  return { kind: 'named', teamMemberId: named, name, until };
}

export function decisionFor(waitingOn: WaitingOn, viewer: BoardViewer): DecisionState {
  if (!viewer.canDecide) {
    const floor = OPERATOR_ROLE_COPY.approver.label;
    return {
      allowed: false,
      why: 'below_floor',
      reason: `Only an ${floor} or above can decide.`,
    };
  }
  switch (waitingOn.kind) {
    case 'named':
      if (waitingOn.teamMemberId === viewer.teamMemberId) {
        return { allowed: true, outOfRoute: false };
      }
      return {
        allowed: false,
        why: 'named_elsewhere',
        reason: waitingOn.until
          ? `Waits on ${waitingOn.name} until ${shortDate(waitingOn.until)}.`
          : `Waits on ${waitingOn.name}.`,
      };
    case 'escalated':
      // The named person is never out of route, however late (the server's
      // `decideNamedApproverGate` checks the name before the clock).
      return { allowed: true, outOfRoute: waitingOn.teamMemberId !== viewer.teamMemberId };
    default:
      return { allowed: true, outOfRoute: false };
  }
}

export function cardFromTask(
  task: BoardTaskRow,
  team: TeamRosterRow[],
  viewer: BoardViewer,
): BoardCard {
  const stage = taskStage(task.status);
  const isMine =
    Boolean(viewer.userId) &&
    (task.assignee_profile_id === viewer.userId || task.assigner_profile_id === viewer.userId);
  return {
    id: `task:${task.id}`,
    kind: 'task',
    sourceId: task.id,
    stage,
    title: task.title,
    detail: task.body,
    capability: null,
    outcome: task.status === 'cancelled' ? 'cancelled' : null,
    personName: nameOfProfile(team, task.assignee_profile_id),
    dueDate: task.due_date,
    priority: task.priority,
    createdAt: task.created_at,
    isMine,
    waitingOn: stage === 'waiting' ? { kind: 'unrouted' } : null,
    decision: null,
    moves: isMine && task.status !== 'cancelled' ? (TASK_MOVES[task.status] ?? []) : [],
    entityVersion: null,
    observedClock: null,
  };
}

const SLUG_VERB_MAP: Record<string, string> = {
  create: 'Create',
  add: 'Add',
  upsert: 'Stage',
  update: 'Update',
  delete: 'Delete',
  archive: 'Archive',
  approve: 'Approve',
  publish: 'Publish',
  submit: 'Submit',
  send: 'Send',
  assign: 'Assign',
  invite: 'Invite',
};

const SLUG_TITLE_RE =
  /^([a-z][a-z0-9 _-]*?)[ _-](create|add|upsert|update|delete|archive|approve|publish|submit|send|assign|invite)$/i;
const LEADING_VERB_RE =
  /^(create|add|stage|update|delete|archive|approve|publish|submit|send|assign|invite|set|record|reimburse|draft|review|log)\b/i;
const MACHINE_INTENT_RE =
  /^(?:stage\s+[a-z0-9._-]+\s+for\s+(?:human\s+)?approval|run\s+[a-z0-9._-]+\s+once\s+approved)\.?$/i;
const EMPTY_RECORD_LINE_RE = /^record:\s*not specified by the staged action\.?$/i;

function extractNamedRecordHint(description: string | null): string | null {
  if (!description) return null;
  const match =
    /(?:^|\n)Record:\s*[^\n]*?\b(?:name|title|donor_name|funder_name|subject|to)=([^,\n]+)/i.exec(
      description,
    );
  const hint = match?.[1]?.trim() ?? '';
  return hint.length > 0 ? hint : null;
}

function formatWorkItemTitle(rawTitle: string, description: string | null): string {
  const trimmed = rawTitle.trim();
  if (trimmed.length === 0) return 'Staged proposal';
  if (trimmed.includes(':') || LEADING_VERB_RE.test(trimmed)) return trimmed;
  const match = SLUG_TITLE_RE.exec(trimmed);
  if (!match) return trimmed;
  const noun = match[1].replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const rawVerb = match[2].toLowerCase();
  const verb = noun === 'donor' && rawVerb === 'create' ? 'Add' : SLUG_VERB_MAP[rawVerb];
  const base =
    noun === 'team' && rawVerb === 'invite' ? 'Invite teammate' : `${verb} ${noun}`.trim();
  const hint = extractNamedRecordHint(description);
  return hint ? `${base}: ${hint}` : base;
}

function formatWorkItemDetail(rawDescription: string | null): string | null {
  if (!rawDescription) return null;
  const cleaned = rawDescription
    .split('\n')
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 && !MACHINE_INTENT_RE.test(line) && !EMPTY_RECORD_LINE_RE.test(line),
    );
  return cleaned.length > 0 ? cleaned.join('\n') : 'Awaiting approval before changes run.';
}

export function cardFromWorkItem(
  item: BoardWorkItemRow,
  team: TeamRosterRow[],
  viewer: BoardViewer,
  now: Date,
): BoardCard {
  const stage = workItemStage(item.status);
  const waitingOn = stage === 'waiting' ? waitingOnFor(item, team, now) : null;
  return {
    id: `item:${item.id}`,
    kind: 'work_item',
    sourceId: item.id,
    stage,
    title: formatWorkItemTitle(item.title, item.description),
    detail: formatWorkItemDetail(item.description),
    capability: capabilityLabel(item.capability_key),
    outcome: item.status === 'rejected' ? 'sent_back' : null,
    personName: nameOfProfile(team, item.assigned_to) ?? nameOfProfile(team, item.requested_by),
    dueDate: null,
    priority: item.priority,
    createdAt: item.created_at,
    isMine:
      Boolean(viewer.userId) &&
      (item.requested_by === viewer.userId || item.assigned_to === viewer.userId),
    waitingOn,
    decision: waitingOn ? decisionFor(waitingOn, viewer) : null,
    moves: [],
    entityVersion: item.entity_version,
    observedClock: item.observed_clock,
  };
}

/** True when the card is on the viewer's desk right now. */
export const waitsOnViewer = (card: BoardCard, viewer: BoardViewer): boolean => {
  if (card.stage !== 'waiting' || !card.decision?.allowed) return false;
  if (card.waitingOn?.kind === 'named') return card.waitingOn.teamMemberId === viewer.teamMemberId;
  return viewer.canDecide;
};

export function applyFilter(
  cards: BoardCard[],
  filter: BoardFilter,
  viewer: BoardViewer,
): BoardCard[] {
  if (filter === 'mine') return cards.filter((c) => c.isMine);
  if (filter === 'waiting_on_me') return cards.filter((c) => waitsOnViewer(c, viewer));
  return cards;
}

export function cardsByStage(cards: BoardCard[]): Record<BoardStage, BoardCard[]> {
  const grouped: Record<BoardStage, BoardCard[]> = {
    open: [],
    in_progress: [],
    waiting: [],
    done: [],
  };
  for (const card of cards) grouped[card.stage].push(card);
  return grouped;
}

export function buildBoard(
  input: { tasks: BoardTaskRow[]; workItems: BoardWorkItemRow[] },
  team: TeamRosterRow[],
  viewer: BoardViewer,
  now: Date = new Date(),
): BoardCard[] {
  const cards = [
    ...input.tasks.map((t) => cardFromTask(t, team, viewer)),
    ...input.workItems.map((w) => cardFromWorkItem(w, team, viewer, now)),
  ];
  return cards.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
}
