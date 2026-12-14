import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Search, X } from 'lucide-react';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import type { ConversationIndexEntry } from '../conversations/turnChannel';
import { ChatsHistoryList, DOOR_ICONS } from './ChatsHistoryList';
import { ChatsWindowFoot } from './ChatsWindowFoot';
import {
  canDeleteConversation,
  conversationCountLabel,
  DOOR_LABELS,
  doorFilters,
  emptyHistoryStatus,
  filterHistoryRows,
  groupHistoryRows,
  type ChatsDoorFilter,
  type ChatsHistoryRow,
  type ChatsHistoryStatus,
  type ChatsHistoryView,
} from './chatsHistoryModel';
import styles from './chatsWindow.module.css';

/** How many rows show before "Show N more"; never a silent cap. */
const CHATS_HISTORY_PAGE = 20;

export interface ChatsWindowViewProps {
  /** Every thread this seat can see, newest first, with doors and waiting drafts joined. */
  rows: ChatsHistoryRow[];
  /** The turns read for doors and search; null until read, or when they cannot be. */
  index: Record<string, ConversationIndexEntry> | null;
  indexLoading: boolean;
  indexError: boolean;
  /** False until the shared conversation list has been read once. */
  listLoaded: boolean;
  activeId: string | null;
  scene?: 'morning' | 'evening';
  onClose: () => void;
  /** A picked thread, or null for New chat. */
  onPick: (conversationId: string | null) => void;
  /** Read the history again after a failed read. */
  onRetry: () => void;
  /** Read the turns again after the index failed. */
  onRetryIndex: () => void;
  /** The signed-in seat; only its own threads can be deleted here. */
  viewerId?: string | null;
  /** Delete one thread for good. Absent, the window offers no delete. */
  onDelete?: (conversationId: string) => void;
  /** Delete every thread this seat started. */
  onClearHistory?: () => Promise<{ error: Error | null }>;
}

/**
 * The Chats window as drawn (Chats.dc.html): on the shared dialog contract, with
 * search, door filters, day groups, Show N more and Archived (N) as its own state.
 */
export function ChatsWindowView({
  rows,
  index,
  indexLoading,
  indexError,
  listLoaded,
  activeId,
  scene = 'morning',
  onClose,
  onPick,
  onRetry,
  onRetryIndex,
  viewerId = null,
  onDelete,
  onClearHistory,
}: ChatsWindowViewProps) {
  const titleId = useId();
  const [query, setQuery] = useState('');
  const [door, setDoor] = useState<ChatsDoorFilter>('all');
  const [view, setView] = useState<ChatsHistoryView>('active');
  const [limit, setLimit] = useState(CHATS_HISTORY_PAGE);

  const windowRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const depth = useModalDepth();
  const zIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(true, depth);
  useScrollLock(true);
  useEscapeToClose(true, overlayId, onClose, true);
  useFocusTrap(true, windowRef, searchRef);

  // A door filter needs each thread's turns; until they are read it waits, and
  // when they cannot be read it is switched off rather than showing nothing.
  const doorsUsable = index !== null || indexLoading;
  const activeDoor: ChatsDoorFilter = doorsUsable ? door : 'all';
  const matching = useMemo(
    () => filterHistoryRows(rows, { view, door: activeDoor, query }, index),
    [rows, view, activeDoor, query, index],
  );
  const now = new Date();
  const groups = groupHistoryRows(matching.slice(0, limit), now);
  const archivedCount = rows.filter((row) => row.archived).length;
  const canDelete = (row: ChatsHistoryRow) => canDeleteConversation(row, viewerId);
  const ownedCount = rows.filter(canDelete).length;

  const clearSearch = () => {
    setQuery('');
    setLimit(CHATS_HISTORY_PAGE);
    searchRef.current?.focus();
  };
  const chooseDoor = (next: ChatsDoorFilter) => {
    setDoor(next);
    setLimit(CHATS_HISTORY_PAGE);
  };
  const chooseView = (next: ChatsHistoryView) => {
    setView(next);
    setLimit(CHATS_HISTORY_PAGE);
  };
  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape' || !query) return;
    event.preventDefault();
    event.stopPropagation();
    clearSearch();
  };

  let status: ChatsHistoryStatus = { kind: 'rows' };
  if (!listLoaded || (activeDoor !== 'all' && indexLoading)) {
    status = { kind: 'loading' };
  } else if (rows.length === 0 && indexError) {
    // The shared list swallows a failed read; this window's own read of the same
    // threads failing is what tells an empty history from a broken one.
    status = { kind: 'failed', retry: onRetry };
  } else if (matching.length === 0) {
    status = emptyHistoryStatus(
      { query, view, door: activeDoor },
      { clearSearch, showAll: () => chooseDoor('all'), newChat: () => onPick(null) },
    );
  }

  // Nothing read is not zero read: the count stays blank until there is one.
  const countLabel =
    status.kind === 'loading' || status.kind === 'failed'
      ? ''
      : view === 'archived'
        ? `${matching.length} archived`
        : conversationCountLabel(matching.length);

  return createPortal(
    <div className={styles.layer} data-chats-scene={scene}>
      <ModalDepthContext.Provider value={depth + 1}>
        <button
          type="button"
          className={styles.scrim}
          style={{ zIndex }}
          onClick={onClose}
          aria-label="Close Chats"
          tabIndex={-1}
        />
        <div
          ref={windowRef}
          className={styles.window}
          style={{ zIndex: zIndex + 1 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          data-testid="chats-window"
        >
          <header className={styles.head}>
            <div className={styles.headText}>
              <h2 id={titleId} className={styles.title}>
                Chats
              </h2>
              <p className={styles.subtitle}>Every conversation with Phil, from every door</p>
            </div>
            <button type="button" className={styles.newChat} onClick={() => onPick(null)}>
              <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
              New chat
            </button>
            <button
              type="button"
              className={styles.iconButton}
              onClick={onClose}
              aria-label="Close Chats"
              title="Close Chats"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </header>

          <div className={styles.tools}>
            <div className={styles.search}>
              <Search size={16} aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                className={styles.searchInput}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setLimit(CHATS_HISTORY_PAGE);
                }}
                onKeyDown={onSearchKeyDown}
                placeholder="Search conversations, people or records"
                aria-label="Search conversations"
              />
              {query ? (
                <button
                  type="button"
                  className={styles.clear}
                  onClick={clearSearch}
                  aria-label="Clear search"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <div className={styles.filters} role="group" aria-label="Filter by door">
              {doorFilters(rows).map((filter) => {
                const Icon = filter === 'all' ? null : DOOR_ICONS[filter];
                return (
                  <button
                    key={filter}
                    type="button"
                    className={styles.filter}
                    aria-pressed={filter === activeDoor}
                    disabled={filter !== 'all' && !doorsUsable}
                    onClick={() => chooseDoor(filter)}
                  >
                    {Icon ? <Icon size={14} aria-hidden="true" /> : null}
                    {filter === 'all' ? 'All' : DOOR_LABELS[filter]}
                  </button>
                );
              })}
              <span className={styles.count} aria-live="polite">
                {countLabel}
              </span>
            </div>
          </div>

          <nav className={styles.body} aria-label="Conversations">
            {indexError && rows.length > 0 ? (
              <p className={styles.note} role="status">
                Could not read each thread&apos;s turns; search covers titles.
                <button type="button" className={styles.link} onClick={onRetryIndex}>
                  Try again
                </button>
              </p>
            ) : null}
            <ChatsHistoryList
              status={status}
              groups={groups}
              activeId={activeId}
              hiddenCount={Math.max(0, matching.length - limit)}
              now={now}
              onPick={onPick}
              onShowMore={() => setLimit(matching.length)}
              canDelete={canDelete}
              onDelete={onDelete}
            />
          </nav>

          <ChatsWindowFoot
            view={view}
            archivedCount={archivedCount}
            ownedCount={ownedCount}
            onChooseView={chooseView}
            onClearHistory={listLoaded ? onClearHistory : undefined}
          />
        </div>
      </ModalDepthContext.Provider>
    </div>,
    document.body,
  );
}
