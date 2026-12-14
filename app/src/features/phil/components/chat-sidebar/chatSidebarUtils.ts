type ConversationItem = {
  date?: string | null;
  pinnedAt?: string | null;
};

/** Compact relative time for sidebar rows (e.g. Codex-style lists). */
export const formatSidebarRelativeTime = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const diff = Date.now() - t;
  const sec = Math.floor(diff / 1000);
  if (sec < 45) return 'now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d`;
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

/** Full local date + time for hover cards (pairs with relative label). */
export const formatSidebarAbsoluteDateTime = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

const JUST_UPDATED_MS = 12 * 60 * 1000;

export type ConversationAttention = {
  /** Latest meaningful turn is from Phil and is newer than last-seen `updated_at` (hidden while thread is active). */
  isUnread: boolean;
  /** Recently touched on server; pairs with relative label. */
  isJustUpdated: boolean;
};

export const computeConversationAttention = (
  conversation: {
    id: string;
    date?: string | null;
    previewLastRole?: 'user' | 'assistant' | null;
  },
  lastSeenUpdatedAtById: Record<string, string>,
  activeConversationId: string | null,
): ConversationAttention => {
  const isActive = activeConversationId === conversation.id;
  const updatedMs = conversation.date ? new Date(conversation.date).getTime() : 0;
  if (!Number.isFinite(updatedMs) || updatedMs <= 0) {
    return { isUnread: false, isJustUpdated: false };
  }

  const seenRaw = lastSeenUpdatedAtById[conversation.id];
  const seenMs = seenRaw ? new Date(seenRaw).getTime() : 0;
  const hasSeen = Number.isFinite(seenMs) && seenMs > 0;

  const lastIsAssistant = conversation.previewLastRole === 'assistant';
  /** Assistant message is newer than what we last marked read (or thread never got a last-seen row yet). */
  const isUnread = !isActive && lastIsAssistant && (!hasSeen || updatedMs > seenMs + 750);

  const isJustUpdated = Date.now() - updatedMs < JUST_UPDATED_MS;

  return { isUnread, isJustUpdated };
};

export const sortConversations = <T extends ConversationItem>(items: T[]) =>
  [...items].sort((left, right) => {
    const leftPinned = left.pinnedAt ? 1 : 0;
    const rightPinned = right.pinnedAt ? 1 : 0;

    if (leftPinned !== rightPinned) {
      return rightPinned - leftPinned;
    }

    const leftDate = left.date ? new Date(left.date).getTime() : 0;
    const rightDate = right.date ? new Date(right.date).getTime() : 0;
    return rightDate - leftDate;
  });

/** Max active (non-archived) conversations before oldest are archived automatically. */
export const PHIL_ACTIVE_CONVERSATION_LIMIT = 50;

export type ConversationArchiveEntity = ConversationItem & {
  id: string;
  archivedAt?: string | null;
};

/**
 * Returns IDs of active conversations to archive so active count stays within the limit.
 * Sort is pinned-first, then recent (`sortConversations`) — lowest priority are last and archived first.
 */
export const conversationIdsToArchiveForActiveLimit = <T extends ConversationArchiveEntity>(
  items: T[],
): string[] => {
  const active = items.filter((c) => !c.archivedAt);
  const sorted = sortConversations(active);
  if (sorted.length <= PHIL_ACTIVE_CONVERSATION_LIMIT) return [];
  return sorted.slice(PHIL_ACTIVE_CONVERSATION_LIMIT).map((c) => c.id);
};

/**
 * Applies optimistic `archivedAt` timestamps client-side for IDs returned by
 * {@link conversationIdsToArchiveForActiveLimit}. Persist via `archiveConversation(id, true)` or DB patch.
 */
export const mergeConversationListWithOptimisticArchive = <T extends ConversationArchiveEntity>(
  merged: T[],
): { next: T[]; archivedIds: string[] } => {
  const archivedIds = conversationIdsToArchiveForActiveLimit(merged);
  if (archivedIds.length === 0) return { next: merged, archivedIds: [] };
  const iso = new Date().toISOString();
  const set = new Set(archivedIds);
  const next = merged.map((c) => (set.has(c.id) ? { ...c, archivedAt: iso } : c));
  return { next, archivedIds };
};

/**
 * Cursor-style sidebar ordering: pinned threads first, then unpinned grouped into Home + named folders.
 * Named folders include empty labels from `extraFolderLabels` so drop targets render before any chat is filed.
 */
export function partitionPhilSidebarBuckets<
  T extends ConversationArchiveEntity & {
    workspaceLabel?: string | null;
    pinnedAt?: string | null;
  },
>(
  items: T[],
  extraFolderLabels: readonly string[],
): {
  pinned: T[];
  recentUnpinned: T[];
  folderLabels: string[];
  byFolderLabel: Map<string, T[]>;
} {
  const active = items.filter((c) => !c.archivedAt);
  const pinned = sortConversations(active.filter((c) => Boolean(c.pinnedAt)));
  const unpinned = active.filter((c) => !c.pinnedAt);
  const recentUnpinned = sortConversations(
    unpinned.filter((c) => !String(c.workspaceLabel ?? '').trim()),
  );

  const folderSet = new Set<string>();
  extraFolderLabels.forEach((f) => {
    const t = f.trim();
    if (t && t !== 'General') folderSet.add(t);
  });
  unpinned.forEach((c) => {
    const w = String(c.workspaceLabel ?? '').trim();
    if (w) folderSet.add(w);
  });

  /** Prefer order from `extraFolderLabels` (newest-first when prepended), then any labels only from chats. */
  const orderedLabels: string[] = [];
  const seenFolder = new Set<string>();
  extraFolderLabels.forEach((f) => {
    const label = f.trim();
    if (!label || label === 'General') return;
    if (folderSet.has(label) && !seenFolder.has(label)) {
      orderedLabels.push(label);
      seenFolder.add(label);
    }
  });
  const orphanSorted = Array.from(folderSet)
    .filter((x) => !seenFolder.has(x))
    .sort((a, b) => a.localeCompare(b));
  const folderLabels = [...orderedLabels, ...orphanSorted];
  const byFolderLabel = new Map<string, T[]>();
  folderLabels.forEach((label) => {
    const rows = sortConversations(
      unpinned.filter((c) => String(c.workspaceLabel ?? '').trim() === label),
    );
    byFolderLabel.set(label, rows);
  });

  return { pinned, recentUnpinned, folderLabels, byFolderLabel };
}
