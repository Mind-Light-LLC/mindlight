import React, { useEffect, useRef } from 'react';
import { Copy, Reply } from 'lucide-react';
import {
  buildQuotedReplyRef,
  formatChannelLabel,
  formatMessageTimestamp,
  type QuotedReplyRef,
  type ThreadMessageChannel,
  type ThreadMessageSource,
} from '../../runtime/messageThreading';
import composerStyles from '../philComposer.module.css';
import { renderText } from './renderText';
import styles from './MessageReplyContextMenu.module.css';

export interface ContextMenuTarget {
  readonly source: ThreadMessageSource;
  readonly position: { readonly x: number; readonly y: number };
}

export function renderUserBubbleContent(content: unknown): React.ReactNode {
  if (typeof content !== 'string') return renderText(content);
  const skillMatch = /^(\s*)(\/[A-Za-z0-9_-]+)(?:\s+([\s\S]*))?$/.exec(content);
  if (!skillMatch) return renderText(content);
  const skillToken = skillMatch[2];
  const remainder = skillMatch[3] ?? '';
  return (
    <>
      <span className={composerStyles.userSkillChip} data-testid="phil-user-skill-chip">
        {skillToken}
      </span>
      {remainder ? renderText(remainder) : null}
    </>
  );
}

export function PhilMessageTimestampLine({
  shortTime,
  fullTooltip,
  channel,
  isAssistant = false,
}: {
  readonly shortTime?: string | null;
  readonly fullTooltip?: string;
  readonly channel: ThreadMessageChannel;
  readonly isAssistant?: boolean;
}): React.ReactElement | null {
  if (!shortTime) return null;
  const label = formatChannelLabel(channel);
  return (
    <div
      className={composerStyles.userMetaLine}
      data-testid="phil-message-timestamp"
      title={fullTooltip}
      style={isAssistant ? { marginTop: '0.35rem' } : undefined}
    >
      <span>{isAssistant ? `Phil · ${shortTime} · ${label}` : `${shortTime} · ${label}`}</span>
    </div>
  );
}

export function resolveMessageIso(msg: Record<string, unknown>): string | null {
  for (const key of ['createdAtIso', 'createdAt', 'created_at', 'timestamp'] as const) {
    const raw = msg[key];
    if (typeof raw === 'string' && raw.trim().length > 0) return raw.trim();
  }
  return null;
}

export function resolveMessageChannel(msg: Record<string, unknown>): ThreadMessageChannel {
  const raw = msg.channel;
  if (raw === 'sms' || raw === 'workspace_relay' || raw === 'web') return raw;
  return 'web';
}

export function buildThreadSource(
  msg: Record<string, unknown>,
  idx: number,
  isUser: boolean,
  userName: string | null,
): ThreadMessageSource {
  const id = typeof msg.id === 'string' && msg.id.trim().length > 0 ? msg.id : `msg-${idx}`;
  const text = typeof msg.content === 'string' ? msg.content : '';
  const createdAtIso = resolveMessageIso(msg) ?? new Date().toISOString();
  return {
    id,
    sender: isUser ? 'user' : 'phil',
    authorLabel: isUser ? (userName ?? 'You') : 'Phil',
    text,
    createdAtIso,
    channel: resolveMessageChannel(msg),
  };
}

export function PhilQuotedReplyChip({
  replyTo,
}: {
  readonly replyTo: QuotedReplyRef;
}): React.ReactElement {
  return (
    <div data-testid="phil-quoted-reply-chip" className={styles.quotedReplyChip}>
      <Reply size={11} aria-hidden="true" />
      <span>
        {replyTo.authorLabel}: {replyTo.excerpt}
      </span>
    </div>
  );
}

export interface MessageReplyContextMenuProps {
  message: ThreadMessageSource;
  position: { x: number; y: number };
  onReply: (ref: QuotedReplyRef) => void;
  onCopy?: (text: string) => void;
  onClose: () => void;
  timeZone?: string;
}

/**
 * Right-click (and keyboard-accessible) context menu for both user messages
 * and Phil messages. Shows exact local timestamp + channel origin, and lets
 * the user quote-reply to either their own message or a Phil message.
 */
export function MessageReplyContextMenu({
  message,
  position,
  onReply,
  onCopy,
  onClose,
  timeZone,
}: MessageReplyContextMenuProps): React.ReactElement {
  const menuRef = useRef<HTMLDivElement>(null);
  const ts = formatMessageTimestamp(message.createdAtIso, new Date(), timeZone);
  const channelLabel = formatChannelLabel(message.channel);
  const senderLabel = message.authorLabel?.trim() || (message.sender === 'phil' ? 'Phil' : 'You');

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [onClose]);

  const handleReply = () => {
    onReply(buildQuotedReplyRef(message));
    onClose();
  };

  const handleCopy = () => {
    if (onCopy) {
      onCopy(message.text);
    } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(message.text);
    }
    onClose();
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Message actions for ${senderLabel}`}
      className={styles.menu}
      style={{ left: position.x, top: position.y }}
    >
      <div className={styles.meta}>
        <span className={styles.sender}>
          {senderLabel} · {channelLabel}
        </span>
        <span className={styles.timestamp} data-testid="message-context-timestamp">
          {ts.fullTooltip}
        </span>
      </div>
      <button type="button" role="menuitem" className={styles.item} onClick={handleReply}>
        <Reply size={14} aria-hidden="true" />
        <span>Reply to message</span>
      </button>
      <button type="button" role="menuitem" className={styles.item} onClick={handleCopy}>
        <Copy size={14} aria-hidden="true" />
        <span>Copy text</span>
      </button>
    </div>
  );
}
