/**
 * PhilProgramDraftActionHost: wires chat-prose program-design detection
 * (`parseProgramDesignFromChat`) + the governed executor
 * (`usePhilProgramDraftCreate`) into the slim `PhilProgramDraftAction` row, so
 * `PhilAssistantMessageBody` only mounts one element.
 *
 * Renders nothing unless the completed assistant turn parses as a program
 * design; parsing executes nothing — creation happens only on the human click
 * inside `PhilProgramDraftAction`. No `any`.
 */

import React from 'react';
import { PhilProgramDraftAction } from './PhilProgramDraftAction';
import { parseProgramDesignFromChat } from '../utils/parseProgramDesignFromChat';
import { usePhilProgramDraftCreate } from '../hooks/usePhilProgramDraftCreate';

export interface PhilProgramDraftActionHostProps {
  /** Loose chat message row (the message shape is untyped at this seam). */
  msg: Record<string, unknown>;
  nonprofitId: string | null | undefined;
  conversationId: string | null;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
  /**
   * True only when the turn is complete (not streaming / typewriting), the
   * thread is writable, and no other create affordance (intake, work builder,
   * draft bundle, LAM plan) owns the row.
   */
  enabled: boolean;
  /** Nearest preceding user prompt (carries the `/program_creation` token). */
  precedingUserText: string | null;
}

export function PhilProgramDraftActionHost({
  msg,
  nonprofitId,
  conversationId,
  userId,
  userEmail,
  userName,
  enabled,
  precedingUserText,
}: PhilProgramDraftActionHostProps) {
  const create = usePhilProgramDraftCreate(nonprofitId, {
    userId,
    userEmail,
    userName,
    conversationId,
  });

  const content = typeof msg.content === 'string' ? msg.content : '';
  const messageId =
    typeof msg.messageId === 'string' ? msg.messageId : typeof msg.id === 'string' ? msg.id : null;
  // An entity receipt means this turn already created something; stand down.
  const hasEntityCard = Boolean(msg.entityCard);
  const npId = typeof nonprofitId === 'string' && nonprofitId.trim() ? nonprofitId : null;

  const draft = React.useMemo(() => {
    if (!enabled || !npId || hasEntityCard || !content.trim()) return null;
    return parseProgramDesignFromChat({
      messageText: content,
      userPromptText: precedingUserText,
      messageId,
    });
  }, [enabled, npId, hasEntityCard, content, messageId, precedingUserText]);

  if (!draft) return null;
  return <PhilProgramDraftAction draft={draft} allowCreate onCreate={create} />;
}
