/**
 * Message Timestamps & Quoted Reply Threading (Phase 4).
 *
 * Gives every user message and Phil message:
 * 1. Exact local timestamps (short clock time, relative label, and full tooltip)
 *    so users can always see when someone messaged back and when Phil responded.
 * 2. Quoted reply references (`QuotedReplyRef`) usable from right-clicking either
 *    your own message or a Phil message, passing structured grounding to Phil.
 *
 * Pure deterministic helpers only. No React, no network I/O, no `any`.
 */

export type ThreadMessageSender = 'user' | 'phil';
export type ThreadMessageChannel = 'web' | 'sms' | 'workspace_relay';

export interface ThreadMessageSource {
  readonly id: string;
  readonly sender: ThreadMessageSender;
  readonly authorLabel?: string;
  readonly text: string;
  readonly createdAtIso: string;
  readonly channel?: ThreadMessageChannel;
}

export interface FormattedMessageTimestamp {
  /** Clock time such as "9:56 PM". */
  readonly shortTime: string;
  /** Human-friendly label such as "Just now", "4m ago", or "Dec 10, 9:56 PM". */
  readonly relativeLabel: string;
  /** Full date and clock time for tooltips and context menu headers. */
  readonly fullTooltip: string;
  readonly iso: string;
}

export interface QuotedReplyRef {
  readonly messageId: string;
  readonly sender: ThreadMessageSender;
  readonly authorLabel: string;
  readonly excerpt: string;
  readonly sentAtIso: string;
  readonly channel: ThreadMessageChannel;
}

export interface ReplyTurnPayload {
  readonly replyToMessageId: string;
  readonly replyExcerpt: string;
  readonly replySender: ThreadMessageSender;
  readonly userText: string;
  readonly promptWithGrounding: string;
}

const MAX_EXCERPT_CHARS = 160;

/** Format an ISO timestamp into clock, relative, and full tooltip strings. */
export function formatMessageTimestamp(
  iso: string,
  now: Date = new Date(),
  timeZone?: string,
): FormattedMessageTimestamp {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return {
      shortTime: '',
      relativeLabel: '',
      fullTooltip: iso,
      iso,
    };
  }

  const timeOpts: Intl.DateTimeFormatOptions = {
    hour: 'numeric',
    minute: '2-digit',
    ...(timeZone ? { timeZone } : {}),
  };
  const shortTime = new Intl.DateTimeFormat('en-US', timeOpts).format(parsed);

  const fullOpts: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    ...(timeZone ? { timeZone } : {}),
  };
  const fullTooltip = new Intl.DateTimeFormat('en-US', fullOpts).format(parsed);

  const diffMs = now.getTime() - parsed.getTime();
  const diffMin = Math.floor(diffMs / 60_000);

  let relativeLabel: string;
  if (diffMs >= 0 && diffMs < 60_000) {
    relativeLabel = 'Just now';
  } else if (diffMin >= 1 && diffMin < 60) {
    relativeLabel = `${diffMin}m ago`;
  } else if (diffMin >= 60 && diffMin < 24 * 60 && parsed.getDate() === now.getDate()) {
    relativeLabel = shortTime;
  } else {
    const dayOpts: Intl.DateTimeFormatOptions = {
      month: 'short',
      day: 'numeric',
      ...(timeZone ? { timeZone } : {}),
    };
    const datePart = new Intl.DateTimeFormat('en-US', dayOpts).format(parsed);
    relativeLabel = `${datePart}, ${shortTime}`;
  }

  return {
    shortTime,
    relativeLabel,
    fullTooltip,
    iso: parsed.toISOString(),
  };
}

/** Build a clean, bounded quoted reply reference from either a user or Phil message. */
export function buildQuotedReplyRef(message: ThreadMessageSource): QuotedReplyRef {
  const collapsed = message.text.replace(/\s+/g, ' ').trim();
  const excerpt =
    collapsed.length > MAX_EXCERPT_CHARS
      ? `${collapsed.slice(0, MAX_EXCERPT_CHARS - 3).trimEnd()}...`
      : collapsed;

  const authorLabel = message.authorLabel?.trim() || (message.sender === 'phil' ? 'Phil' : 'You');

  return {
    messageId: message.id,
    sender: message.sender,
    authorLabel,
    excerpt,
    sentAtIso: message.createdAtIso,
    channel: message.channel ?? 'web',
  };
}

/** Build the structured prompt payload when replying to a specific prior message. */
export function buildReplyTurnPayload(
  replyRef: QuotedReplyRef,
  userText: string,
): ReplyTurnPayload {
  const cleanText = userText.trim();
  const speaker = replyRef.sender === 'phil' ? 'Phil' : replyRef.authorLabel;
  const promptWithGrounding = [
    `[Replying to ${speaker} (${replyRef.sentAtIso}): "${replyRef.excerpt}"]`,
    cleanText,
  ].join('\n');

  return {
    replyToMessageId: replyRef.messageId,
    replyExcerpt: replyRef.excerpt,
    replySender: replyRef.sender,
    userText: cleanText,
    promptWithGrounding,
  };
}

/** Human-readable channel badge label for context menus and tooltips. */
export function formatChannelLabel(channel: ThreadMessageChannel | undefined): string {
  if (channel === 'sms') return 'SMS';
  if (channel === 'workspace_relay') return 'Shared Workspace';
  return 'Web';
}
