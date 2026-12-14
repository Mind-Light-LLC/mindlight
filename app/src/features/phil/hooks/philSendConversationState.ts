import type { Dispatch, SetStateAction } from 'react';
import { isConversationTitlePlaceholder } from '../constants/conversationTitles';
import type { PhilConversationSummary, PhilMessage } from '../types';
import {
  buildFallbackConversationTitle,
  clampConversationActionTitle,
  MAX_FIRST_ACTION_TITLE_CHARS,
  summarizeFirstConversationAction,
  type FirstConversationActionInput,
} from '../utils/firstActionConversationTitle';
import {
  extractPhilWorkflowTraceLabelsFromMessages,
  formatPhilConversationPreviewSnippet,
} from '../utils/philSidebarPreview';

export {
  buildFallbackConversationTitle,
  clampConversationActionTitle,
  MAX_FIRST_ACTION_TITLE_CHARS,
  summarizeFirstConversationAction,
  type FirstConversationActionInput,
};

type PersistMessagesFn = (
  messages: unknown[],
  activeId: string | null,
  title: string | null,
  options?: Record<string, unknown>,
) => Promise<{ error: Error | null }> | void;

type SetConversationsFn = Dispatch<SetStateAction<PhilConversationSummary[]>>;

/** Single-line preview for Phil sidebar rows (matches list load heuristics). */
export const sidebarPreviewText = (raw: string) => formatPhilConversationPreviewSnippet(raw);

export const isPhilPlaceholderConversationTitle = (title: string | undefined | null) =>
  isConversationTitlePlaceholder(title);

const updateConversationSummary = ({
  activeConversationId,
  jobStatus,
  modeKey,
  setConversations,
  userMessage,
  assistantPreview,
  finalMessages,
}: {
  activeConversationId: string | null;
  jobStatus: string;
  modeKey: string;
  setConversations: SetConversationsFn;
  userMessage: string;
  assistantPreview?: string | null;
  finalMessages?: PhilMessage[];
}) => {
  if (!activeConversationId) return null;

  const useAssistant = assistantPreview != null && String(assistantPreview).trim().length > 0;
  const previewBody = sidebarPreviewText(useAssistant ? String(assistantPreview) : userMessage);
  const previewLastRole: 'user' | 'assistant' = useAssistant ? 'assistant' : 'user';
  const extractedTraceLabels =
    finalMessages !== undefined ? extractPhilWorkflowTraceLabelsFromMessages(finalMessages) : null;
  const tracePatch =
    finalMessages !== undefined
      ? {
          workflowTraceLabels:
            extractedTraceLabels && extractedTraceLabels.length > 0 ? extractedTraceLabels : null,
        }
      : {};

  setConversations((previous) =>
    previous.map((item) =>
      item.id === activeConversationId
        ? {
            ...item,
            preview: previewBody,
            previewLastRole,
            modeKey,
            lastJobStatus: jobStatus,
            ...tracePatch,
          }
        : item,
    ),
  );

  return null;
};

export const persistDetectedActionTurn = ({
  activeConversationId,
  finalMessages,
  modeKey,
  persistMessages,
  setConversations,
  userMessage,
  workspacePersist,
}: {
  activeConversationId: string | null;
  finalMessages: PhilMessage[];
  modeKey: string;
  persistMessages: PersistMessagesFn;
  setConversations: SetConversationsFn;
  userMessage: string;
  workspacePersist: Record<string, unknown>;
}) => {
  const lastAssistant = [...finalMessages]
    .reverse()
    .find(
      (m) =>
        m.role === 'assistant' &&
        typeof m.content === 'string' &&
        String(m.content).trim().length > 0 &&
        m.type !== 'job-window' &&
        m.type !== 'system-note',
    );

  updateConversationSummary({
    activeConversationId,
    jobStatus: 'awaiting_input',
    modeKey,
    setConversations,
    userMessage,
    assistantPreview: lastAssistant?.content ? String(lastAssistant.content) : null,
    finalMessages,
  });

  persistMessages(finalMessages, activeConversationId, null, {
    modeKey,
    lastJobStatus: 'awaiting_input',
    ...workspacePersist,
  });
};

export const persistAssistantTurn = ({
  activeConversationId,
  assistantResponse,
  currentTaskId,
  finalMessages,
  jobStatus,
  modeKey,
  persistMessages,
  setConversations,
  userMessage,
  workspacePersist,
}: {
  activeConversationId: string | null;
  assistantResponse: string;
  currentTaskId: string | null;
  finalMessages: PhilMessage[];
  jobStatus: string;
  modeKey: string;
  persistMessages: PersistMessagesFn;
  setConversations: SetConversationsFn;
  userMessage: string;
  workspacePersist: Record<string, unknown>;
}) => {
  updateConversationSummary({
    activeConversationId,
    jobStatus,
    modeKey,
    setConversations,
    userMessage,
    assistantPreview: assistantResponse,
    finalMessages,
  });

  persistMessages(finalMessages, activeConversationId, null, {
    currentTaskId,
    modeKey,
    lastJobStatus: jobStatus,
    ...workspacePersist,
  });
};
