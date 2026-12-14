import { neutralGlass } from '@styles/accentGlass';
/* eslint-disable max-lines, max-lines-per-function */
import React, { useMemo, useState } from 'react';
// eslint-disable-next-line no-unused-vars
import { motion } from 'framer-motion';
import { File as FileIcon, ShieldCheck } from 'lucide-react';
import { useMessageBubbleTone } from '@hooks/useMessageBubbleTone';
import { formatMessageTimestamp, type QuotedReplyRef } from '../runtime/messageThreading';
import {
  MessageReplyContextMenu,
  PhilMessageTimestampLine,
  PhilQuotedReplyChip,
  buildThreadSource,
  renderUserBubbleContent,
  resolveMessageChannel,
  resolveMessageIso,
  type ContextMenuTarget,
} from './phil-chat-messages/MessageReplyContextMenu';
import { renderText } from './phil-chat-messages/renderText';
import { PhilAssistantMessageBody } from './phil-chat-messages/PhilAssistantMessageBody';
import { PhilCitationNamesProvider } from '../citations/PhilCitationNamesContext';
import composerStyles from './philComposer.module.css';
import reactionStyles from './philUserReaction.module.css';

/* ─── Main Chat Messages ────────────────────────────────────────── */
export const PhilChatMessages = ({
  messages,
  setMessages: _setMessages,
  setInput: _setInput,
  streamingIdx,
  setStreamingIdx,
  thinkingState,
  nonprofitId,
  userId = null,
  userEmail = null,
  userName = null,
  conversationId = null,
  /** When false (e.g. read-only shared thread), hide intake submit. */
  allowDomainIntakeSubmit = true,
  onExecuteUiAction,
  onRewindFromMessage: _onRewindFromMessage,
  canRewind: _canRewind = false,
  onFocusInput: _onFocusInput,
  lamExecutionEnabled = false,
  lamApplyingRunId = null,
  onApplyLamPlan,
  onApplyCardActions,
  onNavigateFromCard,
  onReplyToMessage = null,
  philModeKey: _philModeKey = null,
  /** When the active clarify turn is docked onto the composer, hide its in-thread copy. */
  activeClarifyDocked = false,
  inlineBrowserEnabled = undefined,
  onBrowserSessionAction = undefined,
  onTriggerBrowserDeliverable = undefined,
}) => {
  const [contextMenu, setContextMenu] = useState<ContextMenuTarget | null>(null);

  const handleOpenContextMenu = (
    event: React.MouseEvent,
    msg: Record<string, unknown>,
    idx: number,
    isUser: boolean,
  ) => {
    event.preventDefault();
    setContextMenu({
      source: buildThreadSource(msg, idx, isUser, userName),
      position: { x: event.clientX, y: event.clientY },
    });
  };

  const handleSelectReply = (ref: QuotedReplyRef) => {
    if (typeof onReplyToMessage === 'function') onReplyToMessage(ref);
    else {
      if (typeof _setInput === 'function') _setInput(`> ${ref.authorLabel}: ${ref.excerpt}\n`);
      if (typeof _onFocusInput === 'function') _onFocusInput();
    }
  };
  const lastAssistantMessageIdx = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]?.role === 'assistant') return i;
    }
    return -1;
  }, [messages]);

  // The person's own bubble tone, chosen under Settings > Appearance
  // (DR-002/A5). The colours live in philComposer.module.css; this only says
  // which tone to paint.
  const [bubbleTone] = useMessageBubbleTone();

  return (
    <PhilCitationNamesProvider nonprofitId={nonprofitId}>
      {messages.map((msg, idx) => {
        const isUser = msg.role === 'user';
        const isAudit = msg.type === 'audit-log';
        const isActionCard = msg.type === 'action-card';
        const isLamPlanRow =
          msg.role === 'assistant' &&
          Array.isArray(msg.taskActions) &&
          (msg.taskActions as unknown[]).length > 0 &&
          (lamExecutionEnabled || Boolean(msg.lamExecution));
        const isSystemNote = msg.type === 'system-note';
        const isFullWidth = isActionCard;
        /** Legacy: job-window rows are no longer inserted; ignore any persisted. */
        const isJobWindow = msg.type === 'job-window';

        if (isSystemNote || isAudit || isJobWindow) {
          return null;
        }

        // Nearest preceding user prompt: program-design detection reads it for
        // the `/program_creation` skill token (assistant rows only).
        let precedingUserText = null;
        if (!isUser) {
          for (let j = idx - 1; j >= 0; j--) {
            if (messages[j]?.role === 'user' && typeof messages[j].content === 'string') {
              precedingUserText = messages[j].content;
              break;
            }
          }
        }

        const msgRecord = msg as Record<string, unknown>;
        const messageIso = resolveMessageIso(msgRecord);
        const formattedTime = messageIso ? formatMessageTimestamp(messageIso) : null;
        const messageChannel = resolveMessageChannel(msgRecord);
        const replyTo =
          msgRecord.replyTo && typeof msgRecord.replyTo === 'object'
            ? (msgRecord.replyTo as QuotedReplyRef)
            : null;

        return (
          <div
            key={idx}
            // Tag user turns on a non-transformed outer wrapper so the scroll
            // controller measures the resting layout top, never skewed by the
            // entrance spring's initial y/scale transform.
            {...(isUser ? { 'data-phil-user-turn': 'true' } : {})}
            onContextMenu={(event) => handleOpenContextMenu(event, msgRecord, idx, isUser)}
            style={{
              width: '100%',
              marginBottom: '2.75rem',
              marginTop: idx === 0 ? 'auto' : undefined,
              scrollMarginTop: isUser ? '2rem' : undefined,
            }}
          >
            <motion.div
              initial={isUser ? { opacity: 0, y: 26, scale: 0.92 } : { opacity: 0, y: 8 }}
              animate={isUser ? { opacity: 1, y: 0, scale: 1 } : { opacity: 1, y: 0 }}
              transition={
                isUser
                  ? { type: 'spring', stiffness: 460, damping: 28, mass: 0.72 }
                  : { duration: 0.25, ease: 'easeOut' }
              }
              style={{
                display: 'flex',
                gap: 0,
                alignItems: 'flex-start',
                flexDirection: isUser ? 'row-reverse' : 'row',
                width: '100%',
                transformOrigin: isUser ? 'bottom right' : undefined,
              }}
            >
              {/* Message content */}
              <div
                style={{
                  // A 75% cap is right for a USER turn: it is a right-aligned
                  // bubble, and a short prompt stretched across the panel reads as
                  // a wall. It was wrong for an assistant turn, which is not a
                  // bubble but the answer itself, so every long reply wrapped into
                  // a narrow column with a quarter of the panel left empty beside
                  // it. Assistant turns now use the full response width.
                  maxWidth: isFullWidth || !isUser ? '100%' : '75%',
                  width: isFullWidth ? '100%' : isUser ? 'auto' : '100%',
                }}
              >
                {isActionCard ? (
                  <div
                    style={{
                      padding: '1.25rem',
                      background: String(neutralGlass().background),
                      borderRadius: '12px',
                      border: '1px solid var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '0.97rem',
                        color: 'var(--ml-color-text-primary, #1a1a17)',
                        marginBottom: '1rem',
                        fontWeight: '500',
                        lineHeight: '1.6',
                      }}
                    >
                      {renderText(msg.content)}
                    </div>
                  </div>
                ) : isUser ? (
                  /* ─── User message: right-aligned solid bubble ─── */
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.3rem',
                      alignItems: 'flex-end',
                    }}
                  >
                    {replyTo ? <PhilQuotedReplyChip replyTo={replyTo} /> : null}
                    {msg.attachment && (
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          background: 'var(--ml-color-bg-muted, rgba(26, 26, 23, 0.05))',
                          padding: '0.3rem 0.6rem',
                          borderRadius: '8px',
                          fontSize: '0.7rem',
                          fontWeight: '600',
                          color: 'var(--ml-color-text-muted, #6b6a64)',
                        }}
                      >
                        <FileIcon size={12} /> {msg.attachment.name}
                      </div>
                    )}
                    {/* The user bubble, in the tone they chose (warm by
                      default), with optional /skill chip, tapback reaction,
                      and approver attribution; Retry button is removed. */}
                    <div
                      className={`${reactionStyles.userBubbleAnchor} ${
                        typeof msg.reactionEmoji === 'string' && msg.reactionEmoji.trim().length > 0
                          ? reactionStyles.userBubbleAnchorReacted
                          : ''
                      }`}
                    >
                      <div
                        className={composerStyles.userBubble}
                        data-tone={bubbleTone}
                        data-testid="phil-user-bubble"
                      >
                        {renderUserBubbleContent(msg.content)}
                      </div>
                      {typeof msg.reactionEmoji === 'string' &&
                      msg.reactionEmoji.trim().length > 0 ? (
                        <span
                          className={reactionStyles.userReactionPill}
                          data-testid="phil-user-reaction"
                          aria-label={`Phil reacted ${msg.reactionEmoji.trim()}`}
                        >
                          {msg.reactionEmoji.trim()}
                        </span>
                      ) : null}
                    </div>
                    {Array.isArray(msg.approvers) && msg.approvers.length > 0 ? (
                      <div
                        className={composerStyles.userMetaLine}
                        data-testid="phil-user-approvers"
                      >
                        <ShieldCheck size={12} aria-hidden />
                        <span>
                          Needs approval from{' '}
                          {msg.approvers
                            .map((approver: { name?: string }) => approver.name)
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      </div>
                    ) : null}
                    <PhilMessageTimestampLine
                      shortTime={formattedTime?.shortTime}
                      fullTooltip={formattedTime?.fullTooltip}
                      channel={messageChannel}
                    />
                  </div>
                ) : (
                  <>
                    <PhilAssistantMessageBody
                      msg={msg}
                      idx={idx}
                      streamingIdx={streamingIdx}
                      setStreamingIdx={setStreamingIdx}
                      thinkingState={thinkingState}
                      lastAssistantMessageIdx={lastAssistantMessageIdx}
                      nonprofitId={nonprofitId}
                      conversationId={conversationId}
                      userId={userId}
                      userEmail={userEmail}
                      userName={userName}
                      allowDomainIntakeSubmit={allowDomainIntakeSubmit}
                      lamExecutionEnabled={lamExecutionEnabled}
                      lamApplyingRunId={lamApplyingRunId}
                      onApplyLamPlan={onApplyLamPlan}
                      onApplyCardActions={onApplyCardActions}
                      onNavigateFromCard={onNavigateFromCard}
                      onExecuteUiAction={onExecuteUiAction}
                      isLamPlanRow={isLamPlanRow}
                      precedingUserText={precedingUserText}
                      activeClarifyDocked={activeClarifyDocked}
                      inlineBrowserEnabled={inlineBrowserEnabled}
                      onBrowserSessionAction={onBrowserSessionAction}
                      onTriggerBrowserDeliverable={onTriggerBrowserDeliverable}
                    />
                    <PhilMessageTimestampLine
                      shortTime={formattedTime?.shortTime}
                      fullTooltip={formattedTime?.fullTooltip}
                      channel={messageChannel}
                      isAssistant
                    />
                  </>
                )}
              </div>
            </motion.div>
          </div>
        );
      })}
      {contextMenu ? (
        <MessageReplyContextMenu
          message={contextMenu.source}
          position={contextMenu.position}
          onReply={handleSelectReply}
          onClose={() => setContextMenu(null)}
        />
      ) : null}
    </PhilCitationNamesProvider>
  );
};
