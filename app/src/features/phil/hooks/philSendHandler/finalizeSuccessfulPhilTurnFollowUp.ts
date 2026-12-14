import type { Dispatch, SetStateAction } from 'react';
import { intelligenceApi } from '../../../../api';
import { reportPhilOperationalIssue } from '@lib/monitoring';
import type { PhilConversationSummary, PhilMessage } from '../../types';
import type { PhilSendMessageRow } from './types';
import {
  isPhilPlaceholderConversationTitle,
  sidebarPreviewText,
  summarizeFirstConversationAction,
} from '../philSendConversationState';
import { extractPhilWorkflowTraceLabelsFromMessages } from '../../utils/philSidebarPreview';

export type PhilAutoTitleFirstTurnFn = (
  conversationId: string,
  userMessage: string,
  assistantPreview: string,
) => void;

let memoryCaptureFailures = 0;

/**
 * Memory capture is best effort and must never block or fail the turn, but a
 * failure is reported (ids, a session counter, no message content) instead of
 * vanishing. The API resolves `{ error }` rather than throwing, so both paths
 * are checked.
 */
export function reportPhilMemoryCaptureFailure(conversationId: string, err: unknown): void {
  memoryCaptureFailures += 1;
  reportPhilOperationalIssue('phil_memory_capture_failed', {
    conversationId,
    failuresThisSession: memoryCaptureFailures,
    errorName: err instanceof Error ? err.name : typeof err,
  });
}

/** Sidebar preview, persist, auto-title, memory capture, after the assistant row is committed. */
export async function runPhilTurnConversationFollowUp(args: {
  activeConversationId: string | null;
  finalMessages: PhilSendMessageRow[];
  responseContent: string;
  userMessage: string;
  modeKey: string;
  response: Record<string, unknown>;
  dataTaskState: { id?: string } | null | undefined;
  uiJobs: unknown[];
  setConversations: Dispatch<SetStateAction<PhilConversationSummary[]>>;
  persistMessages: (
    messages: PhilMessage[],
    conversationId: string | null,
    title: string | null,
    meta?: Record<string, unknown>,
  ) => Promise<{ error: Error | null }>;
  nonprofit: { id?: string } | null | undefined;
  workspacePersist: Record<string, unknown>;
  philDebugId: string | null;
  onAutoTitleFirstTurn?: PhilAutoTitleFirstTurnFn;
}): Promise<void> {
  const {
    activeConversationId,
    finalMessages,
    responseContent,
    userMessage,
    modeKey,
    response,
    dataTaskState,
    uiJobs,
    setConversations,
    persistMessages,
    nonprofit,
    workspacePersist,
    onAutoTitleFirstTurn,
  } = args;

  const userTurns = finalMessages.filter((m) => m.role === 'user');
  const userMsgCount = userTurns.length;
  const firstUserContent =
    typeof userTurns[0]?.content === 'string' && userTurns[0].content.trim().length > 0
      ? userTurns[0].content
      : userMessage;
  const fallbackActionTitle = summarizeFirstConversationAction({ userMessage: firstUserContent });

  if (activeConversationId) {
    const assistantPreview = sidebarPreviewText(responseContent);
    const workflowTraceLabels = extractPhilWorkflowTraceLabelsFromMessages(finalMessages);
    const finishedStatus = (uiJobs[0] as { status?: string } | undefined)?.status || 'completed';
    setConversations((prev) => {
      const conv = prev.find((c) => (c as { id?: string }).id === activeConversationId);
      if (!conv) return prev;
      return prev.map((c) => {
        if ((c as { id?: string }).id !== activeConversationId) return c;
        const currentTitle = (c as { title?: string }).title;
        return {
          ...c,
          ...(isPhilPlaceholderConversationTitle(currentTitle)
            ? { title: fallbackActionTitle }
            : {}),
          preview: assistantPreview,
          previewLastRole: 'assistant',
          modeKey,
          lastJobStatus: finishedStatus,
          workflowTraceLabels: workflowTraceLabels.length > 0 ? workflowTraceLabels : null,
        };
      });
    });

    if (userMsgCount === 1 && onAutoTitleFirstTurn) {
      onAutoTitleFirstTurn(activeConversationId, userMessage, responseContent);
    }
  }

  const titleToSave = userMsgCount === 1 ? fallbackActionTitle : null;

  // Not awaited here on purpose: the reply is already on screen and the turn
  // should finish now. The save guard behind `persistMessages` awaits the
  // result, retries once, and surfaces a second failure to the chat.
  void persistMessages(finalMessages as PhilMessage[], activeConversationId, titleToSave, {
    currentTaskId:
      (response.taskState as { id?: string } | undefined)?.id || dataTaskState?.id || null,
    modeKey,
    lastJobStatus: (uiJobs[0] as { status?: string } | undefined)?.status || 'completed',
    ...workspacePersist,
  });

  // Capture EVERY successful turn (was 1-in-3): the extractor runs on the
  // economy model tier and dedups via content_hash, so sampling only lost the
  // ends of conversations without meaningfully saving cost.
  if (nonprofit?.id && activeConversationId && responseContent.trim() && userMsgCount > 0) {
    void intelligenceApi
      .captureConversationTurnMemories({
        nonprofitId: nonprofit.id,
        conversationId: activeConversationId,
        lastUserMessage: userMessage,
        lastAssistantMessage: responseContent,
        assistantKey: 'phil',
      })
      .then((result) => {
        if (result?.error) reportPhilMemoryCaptureFailure(activeConversationId, result.error);
      })
      .catch((err: unknown) => reportPhilMemoryCaptureFailure(activeConversationId, err));
  }
}
