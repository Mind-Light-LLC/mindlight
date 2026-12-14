import React, { useMemo } from 'react';
import { ArrowDown, MessageSquare } from 'lucide-react';
import MessageBubble from './MessageBubble';
import SeenReceipts, { type SeenReader } from './SeenReceipts';
import useMessageListScroll from '../../hooks/useMessageListScroll';

/** Past this many rows, skip per-row entry animations to keep renders cheap. */
const ENTRY_ANIMATION_MAX_ROWS = 50;

const formatDateDivider = (iso: string | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
};

const NewMessagesDivider = () => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '0.5rem 0' }}>
    <div style={{ flex: 1, height: 1, background: 'rgba(212,175,55,0.45)' }} />
    <span style={{ fontSize: '0.6rem', fontWeight: 800, color: '#B8860B', letterSpacing: '0.5px' }}>
      NEW
    </span>
    <div style={{ flex: 1, height: 1, background: 'rgba(212,175,55,0.45)' }} />
  </div>
);

type MessageListProps = {
  messages: Array<Record<string, unknown>>;
  /** Overrides the welcome empty state when a timeline filter hides all rows. */
  emptyHint?: string | null;
  userProfiles: Record<string, { full_name?: string; avatar_url?: string; email?: string }>;
  userId?: string;
  channelId?: string | null;
  channelName?: string;
  isDm?: boolean;
  seenReaders?: SeenReader[];
  hasMoreOlder?: boolean;
  loadingOlder?: boolean;
  onLoadOlder?: () => Promise<void> | void;
  onEditMessage?: (messageId: string, newContent: string) => void;
  onDeleteMessage?: (messageId: string, actorName: string) => void;
  onToggleReaction?: (messageId: string, emoji: string) => void;
};

const MessageList = ({
  messages,
  emptyHint = null,
  userProfiles,
  userId,
  channelId,
  channelName,
  seenReaders = [],
  hasMoreOlder = false,
  loadingOlder = false,
  onLoadOlder,
  onEditMessage,
  onDeleteMessage,
  onToggleReaction,
}: MessageListProps) => {
  const grouped = useMemo(() => {
    const items: Array<
      | { type: 'date'; label: string; key: string }
      | { type: 'message'; data: Record<string, unknown>; key: string }
    > = [];
    let lastDate: string | null = null;
    messages.forEach((msg) => {
      const dateLabel = formatDateDivider(msg.created_at as string | undefined);
      if (dateLabel !== lastDate) {
        items.push({ type: 'date', label: dateLabel, key: `date-${dateLabel}` });
        lastDate = dateLabel;
      }
      items.push({ type: 'message', data: msg, key: msg.id as string });
    });
    return items;
  }, [messages]);

  const {
    containerRef,
    handleScroll,
    isAtBottom,
    newCount,
    firstNewMessageId,
    scrollToBottom,
    requestLoadOlder,
  } = useMessageListScroll({
    messages,
    channelId,
    userId,
    hasMoreOlder,
    loadingOlder,
    onLoadOlder,
  });

  const animateEntry = grouped.length <= ENTRY_ANIMATION_MAX_ROWS;

  if (grouped.length === 0) {
    return (
      <div
        data-testid="team-chat-message-scroller"
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.75rem',
          color: '#ccc',
          overflowY: 'auto',
          padding: '1rem 1.5rem',
        }}
      >
        <MessageSquare size={40} strokeWidth={1} color="var(--ml-color-border-subtle)" />
        <div
          style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--ml-color-text-muted, #999)' }}
        >
          {emptyHint ?? `Welcome to ${channelName || 'Team Chat'}`}
        </div>
        {!emptyHint && (
          <div
            style={{ fontSize: '0.8rem', color: 'var(--ml-color-text-muted)', textAlign: 'center' }}
          >
            Send a message to get the conversation started! 👋
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'relative',
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        ref={containerRef}
        data-testid="team-chat-message-scroller"
        onScroll={handleScroll}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '1rem 1.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
          minHeight: 0,
        }}
      >
        {hasMoreOlder && (
          <button
            type="button"
            onClick={requestLoadOlder}
            disabled={loadingOlder}
            style={{
              alignSelf: 'center',
              border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
              background: 'rgba(0,0,0,0.03)',
              borderRadius: 999,
              padding: '0.3rem 0.9rem',
              fontSize: '0.7rem',
              fontWeight: 700,
              color: 'var(--ml-color-text-muted, #888)',
              cursor: loadingOlder ? 'default' : 'pointer',
            }}
          >
            {loadingOlder ? 'Loading…' : 'Load older messages'}
          </button>
        )}
        {grouped.map((item) => {
          if (item.type === 'date') {
            return (
              <div
                key={item.key}
                style={{ display: 'flex', alignItems: 'center', gap: '1rem', margin: '0.75rem 0' }}
              >
                <div style={{ flex: 1, height: 1, background: 'rgba(0,0,0,0.06)' }} />
                <span
                  style={{
                    fontSize: '0.65rem',
                    fontWeight: 700,
                    color: 'var(--ml-color-text-muted)',
                  }}
                >
                  {item.label}
                </span>
                <div style={{ flex: 1, height: 1, background: 'rgba(0,0,0,0.06)' }} />
              </div>
            );
          }
          const bubbleProps = {
            msg: item.data as MessageListProps['messages'][number] & {
              id: string;
              user_id: string;
            },
            userProfiles,
            userId,
            animateEntry,
            onEdit: onEditMessage,
            onDelete: onDeleteMessage,
            onToggleReaction,
          };
          if (newCount > 0 && item.key === firstNewMessageId) {
            return (
              <React.Fragment key={item.key}>
                <NewMessagesDivider />
                <MessageBubble {...bubbleProps} />
              </React.Fragment>
            );
          }
          return <MessageBubble key={item.key} {...bubbleProps} />;
        })}
        <SeenReceipts readers={seenReaders} />
      </div>

      {!isAtBottom && (
        <button
          type="button"
          onClick={() => scrollToBottom('smooth')}
          style={{
            position: 'absolute',
            bottom: '0.85rem',
            right: '1.25rem',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
            background: 'var(--ml-color-surface-card, #fff)',
            borderRadius: 999,
            padding: '0.35rem 0.75rem',
            fontSize: '0.7rem',
            fontWeight: 800,
            color: newCount > 0 ? '#B8860B' : '#666',
            boxShadow: '0 4px 14px rgba(0,0,0,0.12)',
            cursor: 'pointer',
            zIndex: 4,
          }}
        >
          <ArrowDown size={13} />
          {newCount > 0 ? `${newCount} new message${newCount === 1 ? '' : 's'}` : 'Latest'}
        </button>
      )}
    </div>
  );
};

export default MessageList;
