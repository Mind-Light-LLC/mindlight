import React from 'react';
import TypewriterText from '../TypewriterText';
import { useDevice } from '@contexts/DeviceContext';
import { usePhilConversations } from '@contexts/PhilConversationsContext';

/**
 * Recents row title.
 *
 * Normally renders the resolved title statically (no animation on every render).
 * When this conversation was JUST auto-titled by Claude Haiku
 * (`freshlyTitledConversationId`), the title is revealed once with a gentle
 * character-by-character typewriter, then the fresh flag is cleared so it never
 * replays. Respects `prefers-reduced-motion`: reduced-motion users get the full
 * title instantly. This is Mind Light's own treatment, not a copy of any other
 * chat product's title UI.
 */

/** Per-character reveal cadence (ms). Brisk so a short title finishes quickly. */
const TITLE_TYPEWRITER_SPEED_MS = 22;

const titleSpanStyle = (isUnread: boolean, isActive: boolean): React.CSSProperties => ({
  fontSize: '0.74rem',
  fontFamily: "'Manrope', system-ui, sans-serif",
  color: 'var(--ml-color-text-primary, #1a1a17)',
  flex: 1,
  minWidth: 0,
  lineHeight: 1.4,
  fontWeight: isUnread ? 650 : isActive ? 600 : 500,
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
});

type ConversationRowTitleProps = {
  conversationId: string;
  title: string;
  isUnread: boolean;
  isActive: boolean;
};

export function ConversationRowTitle({
  conversationId,
  title,
  isUnread,
  isActive,
}: ConversationRowTitleProps) {
  const { shouldReduceMotion } = useDevice();
  const { freshlyTitledConversationId, clearFreshlyTitledConversation } = usePhilConversations();

  const shouldAnimate =
    !shouldReduceMotion && freshlyTitledConversationId === conversationId && title.length > 0;

  const spanStyle = titleSpanStyle(isUnread, isActive);

  if (!shouldAnimate) {
    return <span style={spanStyle}>{title}</span>;
  }

  return (
    <TypewriterText
      text={title}
      speed={TITLE_TYPEWRITER_SPEED_MS}
      onComplete={() => clearFreshlyTitledConversation(conversationId)}
      renderer={(displayed) => <span style={spanStyle}>{displayed}</span>}
    />
  );
}
