import { useId, useState, type ReactNode } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Hash,
  MessagesSquare,
  Monitor,
  Smartphone,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { SurfaceState } from '@components/ui/SurfaceState';
import type { ConversationDoor } from '../conversations/turnChannel';
import { ChatsDeleteConfirm } from './ChatsDeleteConfirm';
import {
  DOOR_LABELS,
  formatHistoryTime,
  type ChatsHistoryGroup,
  type ChatsHistoryRow,
  type ChatsHistoryStatus,
} from './chatsHistoryModel';
import styles from './chatsWindow.module.css';

export const DOOR_ICONS: Record<ConversationDoor, LucideIcon> = {
  workspace: Monitor,
  text: Smartphone,
  slack: Hash,
};

export interface ChatsHistoryListProps {
  status: ChatsHistoryStatus;
  groups: ChatsHistoryGroup[];
  activeId: string | null;
  /** Rows past the page; shown as "Show N more", never dropped. */
  hiddenCount: number;
  now: Date;
  onPick: (conversationId: string) => void;
  onShowMore: () => void;
  /** Rows this seat may delete; a row it may not shows no delete control. */
  canDelete?: (row: ChatsHistoryRow) => boolean;
  /** Delete one thread for good, after its row's confirm step. */
  onDelete?: (conversationId: string) => void;
}

function DoorBadge({ door }: { door: ConversationDoor }) {
  const Icon = DOOR_ICONS[door];
  return (
    <span className={styles.door}>
      <Icon size={12} aria-hidden="true" />
      {DOOR_LABELS[door]}
    </span>
  );
}

/** Door badges, the folder when there is one, and the time, joined by middots. */
function RowMeta({ id, row, now }: { id: string; row: ChatsHistoryRow; now: Date }) {
  const parts: Array<{ key: string; node: ReactNode }> = (row.doors ?? []).map((door) => ({
    key: door,
    node: <DoorBadge door={door} />,
  }));
  if (row.workspaceLabel) {
    parts.push({
      key: 'folder',
      node: <span className={styles.metaText}>{row.workspaceLabel}</span>,
    });
  }
  const time = formatHistoryTime(row.updatedAt, now);
  if (time) parts.push({ key: 'time', node: <span className={styles.time}>{time}</span> });
  if (parts.length === 0) return null;
  return (
    <span id={id} className={styles.rowMeta}>
      {parts.map((part, i) => (
        <span key={part.key} className={styles.metaPart}>
          {i > 0 ? <span aria-hidden="true">·</span> : null}
          {part.node}
        </span>
      ))}
    </span>
  );
}

function HistoryRow({
  row,
  active,
  now,
  onPick,
  onDelete,
}: {
  row: ChatsHistoryRow;
  active: boolean;
  now: Date;
  onPick: (conversationId: string) => void;
  onDelete?: (conversationId: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  // Named by its title, described by its meta: a screen reader hears the thread
  // first, and the visual registry finds it by that name.
  const metaId = useId();
  const hasMeta =
    (row.doors?.length ?? 0) > 0 ||
    Boolean(row.workspaceLabel) ||
    Boolean(formatHistoryTime(row.updatedAt, now));
  const describedBy = hasMeta ? metaId : '';
  if (confirming && onDelete) {
    return (
      <ChatsDeleteConfirm
        message={`Delete "${row.title}"?`}
        confirmLabel="Delete"
        onCancel={() => setConfirming(false)}
        onConfirm={() => onDelete(row.id)}
      />
    );
  }
  return (
    <div className={styles.rowWrap}>
      <button
        type="button"
        className={styles.row}
        aria-label={row.title}
        aria-describedby={describedBy || undefined}
        aria-current={active ? 'true' : undefined}
        onClick={() => onPick(row.id)}
        data-testid="chats-history-row"
      >
        <span className={styles.rowMain}>
          <span className={styles.rowTitle}>{row.title}</span>
          <RowMeta id={metaId} row={row} now={now} />
        </span>
        <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />
      </button>
      {onDelete ? (
        <button
          type="button"
          className={styles.rowDelete}
          aria-label={`Delete ${row.title}`}
          title="Delete conversation"
          onClick={() => setConfirming(true)}
          data-testid="chats-history-delete"
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

/** The body of the Chats window: one state, or the rows grouped by day. */
export function ChatsHistoryList({
  status,
  groups,
  activeId,
  hiddenCount,
  now,
  onPick,
  onShowMore,
  canDelete,
  onDelete,
}: ChatsHistoryListProps) {
  const idBase = useId();

  if (status.kind === 'loading') {
    return (
      <div className={styles.state}>
        <SurfaceState state="loading" shape="rows" lines={4} label="Loading conversations" />
      </div>
    );
  }
  if (status.kind === 'failed') {
    return (
      <div className={styles.state}>
        <SurfaceState
          state="error"
          title="Your conversations could not be loaded"
          message="Nothing was changed. Check your connection, then try again."
          retry={status.retry}
        />
      </div>
    );
  }
  if (status.kind === 'empty') {
    return (
      <div className={styles.state}>
        <SurfaceState
          state="empty"
          icon={MessagesSquare}
          title={status.title}
          description={status.description}
          action={status.action}
        />
      </div>
    );
  }

  return (
    <>
      {groups.map((group) => {
        const headingId = `${idBase}-${group.id}`;
        return (
          <section key={group.id} aria-labelledby={headingId}>
            <h3 id={headingId} className={styles.group}>
              {group.label}
            </h3>
            {group.rows.map((row) => (
              <HistoryRow
                key={row.id}
                row={row}
                active={row.id === activeId}
                now={now}
                onPick={onPick}
                onDelete={onDelete && canDelete?.(row) ? onDelete : undefined}
              />
            ))}
          </section>
        );
      })}
      {hiddenCount > 0 ? (
        <button type="button" className={styles.showMore} onClick={onShowMore}>
          Show {hiddenCount} more
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      ) : null}
    </>
  );
}
