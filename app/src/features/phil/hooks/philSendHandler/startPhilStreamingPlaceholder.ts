import { createPhilDebugId } from '@lib/philDiagnostics';
import { startPhilTurnThinking } from '../philSendThinkingFlow';
import type { PhilMessage, PhilThinkingState } from '../../types';
import type { ExecuteSendOptions } from './types';
import type { Dispatch, SetStateAction } from 'react';

interface StartPhilStreamingPlaceholderArgs {
  persistMessages: ExecuteSendOptions['persistMessages'];
  updatedMessages: PhilMessage[];
  activeConversationId: string | null;
  workspacePersist: Record<string, unknown>;
  modeKey?: string | null;
  setMessages: ExecuteSendOptions['setMessages'];
  setThinkingState: Dispatch<SetStateAction<PhilThinkingState>>;
}

interface StartPhilStreamingPlaceholderResult {
  philDebugId: string;
  provisionalJobId: string;
  streamingReplaceJobId: string;
}

function persistMessagesWithoutBlocking(
  persist: ExecuteSendOptions['persistMessages'],
  messages: PhilMessage[],
  activeConversationId: string | null,
  meta: Record<string, unknown>,
): void {
  void persist(messages, activeConversationId, null, meta)
    .then((result) => {
      if (result.error) {
        console.warn('[Phil] non-blocking chat persist failed:', result.error);
      }
    })
    .catch((error: unknown) => {
      console.warn('[Phil] non-blocking chat persist threw:', error);
    });
}

export function startPhilStreamingPlaceholder({
  persistMessages,
  updatedMessages,
  activeConversationId,
  workspacePersist,
  modeKey,
  setMessages,
  setThinkingState,
}: StartPhilStreamingPlaceholderArgs): StartPhilStreamingPlaceholderResult {
  const philDebugId = createPhilDebugId();
  const provisionalJobId = `phil-http-${philDebugId}`;

  setMessages((prev) => [
    ...prev,
    {
      role: 'assistant',
      content: '',
      toolTrace: [],
      streamingJobId: provisionalJobId,
      modeKey: modeKey || 'phil',
    },
  ]);
  startPhilTurnThinking(setThinkingState);

  persistMessagesWithoutBlocking(
    persistMessages,
    updatedMessages,
    activeConversationId,
    workspacePersist,
  );
  persistMessagesWithoutBlocking(persistMessages, updatedMessages, activeConversationId, {
    modeKey: modeKey || 'phil',
    lastJobStatus: 'processing',
    ...workspacePersist,
  });

  return {
    philDebugId,
    provisionalJobId,
    streamingReplaceJobId: provisionalJobId,
  };
}
