import type { EmptyStateAction } from '@components/ui/EmptyState';
import type { ConversationDoor, ConversationIndexEntry } from '../conversations/turnChannel';

/**
 * The Chats history as data: one list of every conversation with Phil, from
 * every door, grouped by day. Pure, so the window and its tests share it.
 */

/** One conversation as the history shows it, read off the shared conversation list. */
export interface ChatsConversation {
  id: string;
  title: string;
  updatedAt: string | null;
  preview: string;
  workspaceLabel: string | null;
  archived: boolean;
  /** Who started the thread; null when the list did not say (a thread made here). */
  ownerUserId: string | null;
}

export interface ChatsHistoryRow extends ChatsConversation {
  /** Null until the index has read the thread's turns. */
  doors: ConversationDoor[] | null;
}

export interface ChatsHistoryGroup {
  id: string;
  label: string;
  rows: ChatsHistoryRow[];
}

export type ChatsDoorFilter = 'all' | ConversationDoor;
export type ChatsHistoryView = 'active' | 'archived';

export const DOOR_LABELS: Record<ConversationDoor, string> = {
  workspace: 'Workspace',
  text: 'Text',
  slack: 'Slack',
};

const PLACEHOLDER_TITLE = 'New conversation';

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Reads one entry of the shared list, or null when it has no id. */
export function readChatsConversation(raw: unknown): ChatsConversation | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const id = text(record.id);
  if (!id) return null;
  return {
    id,
    title: text(record.title) || PLACEHOLDER_TITLE,
    updatedAt: text(record.date) || null,
    preview: text(record.preview),
    workspaceLabel: text(record.workspaceLabel) || null,
    archived: Boolean(record.archivedAt),
    ownerUserId: text(record.ownerUserId) || null,
  };
}

/**
 * Only a thread's owner may delete it. A teammate's thread shared with the org
 * shows here too, and deleting it is not this seat's call; a thread with no
 * recorded owner was made in this session, so it is the viewer's own.
 */
export function canDeleteConversation(
  conversation: Pick<ChatsConversation, 'ownerUserId'>,
  viewerId: string | null,
): boolean {
  if (!viewerId) return false;
  return conversation.ownerUserId === null || conversation.ownerUserId === viewerId;
}

function timeOf(iso: string | null): number {
  const at = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(at) ? Number.NEGATIVE_INFINITY : at;
}

/** Newest first; a thread with no readable date sinks to the end. */
export function buildHistoryRows(
  conversations: readonly ChatsConversation[],
  index: Record<string, ConversationIndexEntry> | null,
): ChatsHistoryRow[] {
  return conversations
    .map((conversation) => ({
      ...conversation,
      doors: index?.[conversation.id]?.doors ?? null,
    }))
    .sort((a, b) => timeOf(b.updatedAt) - timeOf(a.updatedAt));
}

export interface ChatsHistoryFilter {
  view: ChatsHistoryView;
  door: ChatsDoorFilter;
  query: string;
}

/**
 * Every word of the query must appear somewhere in the thread: its title,
 * preview and folder, and, once the index has read them, its turns.
 */
export function filterHistoryRows(
  rows: readonly ChatsHistoryRow[],
  filter: ChatsHistoryFilter,
  index: Record<string, ConversationIndexEntry> | null,
): ChatsHistoryRow[] {
  const terms = filter.query.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    if (row.archived !== (filter.view === 'archived')) return false;
    if (filter.door !== 'all' && !row.doors?.includes(filter.door)) return false;
    if (terms.length === 0) return true;
    const haystack = [row.title, row.preview, row.workspaceLabel ?? '', index?.[row.id]?.text ?? '']
      .join('\n')
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

/** All, Workspace and Text always; Slack only once a thread came through it. */
export function doorFilters(rows: readonly ChatsHistoryRow[]): ChatsDoorFilter[] {
  const filters: ChatsDoorFilter[] = ['all', 'workspace', 'text'];
  if (rows.some((row) => row.doors?.includes('slack'))) filters.push('slack');
  return filters;
}

function startOfDay(at: Date): number {
  return new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
}

const DAY_MS = 24 * 60 * 60 * 1000;

function dayDistance(at: Date, now: Date): number {
  return Math.round((startOfDay(now) - startOfDay(at)) / DAY_MS);
}

function groupFor(iso: string | null, now: Date): { id: string; label: string } {
  const ms = iso ? Date.parse(iso) : Number.NaN;
  if (Number.isNaN(ms)) return { id: 'undated', label: 'Earlier' };
  const at = new Date(ms);
  const days = dayDistance(at, now);
  if (days <= 0) return { id: 'today', label: 'Today' };
  if (days === 1) return { id: 'yesterday', label: 'Yesterday' };
  if (at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth()) {
    return { id: 'this-month', label: 'Earlier this month' };
  }
  const month = at.toLocaleDateString('en-US', { month: 'long' });
  const label = at.getFullYear() === now.getFullYear() ? month : `${month} ${at.getFullYear()}`;
  return { id: `${at.getFullYear()}-${at.getMonth() + 1}`, label };
}

/** Today, Yesterday, Earlier this month, then one group per month, in row order. */
export function groupHistoryRows(
  rows: readonly ChatsHistoryRow[],
  now: Date = new Date(),
): ChatsHistoryGroup[] {
  const groups = new Map<string, ChatsHistoryGroup>();
  for (const row of rows) {
    const { id, label } = groupFor(row.updatedAt, now);
    const group = groups.get(id) ?? { id, label, rows: [] };
    group.rows.push(row);
    groups.set(id, group);
  }
  return [...groups.values()];
}

/** A clock time for today and yesterday, a date before that, the year only when it differs. */
export function formatHistoryTime(iso: string | null, now: Date = new Date()): string {
  const ms = iso ? Date.parse(iso) : Number.NaN;
  if (Number.isNaN(ms)) return '';
  const at = new Date(ms);
  if (dayDistance(at, now) <= 1) {
    return at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  return at.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(at.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}

/** What the list shows: still reading, a failed read, nothing to show, or rows. */
export type ChatsHistoryStatus =
  | { kind: 'loading' }
  | { kind: 'failed'; retry: () => void }
  | { kind: 'empty'; title: string; description: string; action?: EmptyStateAction }
  | { kind: 'rows' };

/** Says why nothing is listed, with the one action that would change it. */
export function emptyHistoryStatus(
  { query, view, door }: ChatsHistoryFilter,
  actions: { clearSearch: () => void; showAll: () => void; newChat: () => void },
): ChatsHistoryStatus {
  if (query.trim()) {
    return {
      kind: 'empty',
      title: 'No conversations match your search',
      description: 'Try another word, a name or a record.',
      action: { label: 'Clear search', onClick: actions.clearSearch },
    };
  }
  if (view === 'archived') {
    return {
      kind: 'empty',
      title: 'No archived conversations',
      description: 'Conversations you archive will show here.',
    };
  }
  if (door !== 'all') {
    return {
      kind: 'empty',
      title: `No conversations came through ${DOOR_LABELS[door]} yet`,
      description: `Threads that came through ${DOOR_LABELS[door]} will show here.`,
      action: { label: 'Show all', onClick: actions.showAll },
    };
  }
  return {
    kind: 'empty',
    title: 'No conversations yet',
    description: 'Start one with New chat.',
    action: { label: 'New chat', onClick: actions.newChat },
  };
}

export function conversationCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'conversation' : 'conversations'}`;
}
