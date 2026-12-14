import type { Dispatch, SetStateAction } from 'react';
import type { PhilConversationSummary, PhilMessage, PhilThinkingState } from '../../types';
import type { MutableRefObject } from 'react';

/**
 * Loose thread row used while assembling sends (user line + tactical assistant blob).
 * Cast to `PhilMessage[]` only at boundaries (`persistMessages`, `setMessages`).
 */
export type PhilSendMessageRow = Record<string, unknown> & {
  role?: string;
  content?: string;
  type?: string;
  attachment?: File | null;
  /** Pre-floor verified answer text (post cite-or-strip envelope text). */
  verifiedText?: string;
  /** True when the streamed prose floor won over collapsed verified text. */
  streamedFloorUsed?: boolean;
};

export interface ExecuteSendOptions {
  userMessage: string;
  sentAttachment: File | null;
  currentMessages: PhilMessage[];
  nonprofit: { id?: string; name?: string | null } | null | undefined;
  user: { id?: string } | null | undefined;
  assistantRuntime: unknown;
  setMessages: Dispatch<SetStateAction<PhilMessage[]>>;
  /** Narrow setter from `usePhilIsTypingSetter` (boolean only). */
  setIsTyping: (value: boolean) => void;
  setThinkingState: Dispatch<SetStateAction<PhilThinkingState>>;
  setAssistantRuntime?: Dispatch<SetStateAction<unknown>>;
  persistMessages: (
    messages: PhilMessage[],
    conversationId: string | null,
    title: string | null,
    meta?: Record<string, unknown>,
  ) => Promise<{ error: Error | null }>;
  activeConversationId: string | null;
  setConversations: Dispatch<SetStateAction<PhilConversationSummary[]>>;
  modeKey?: string | null;
  /**
   * The dock's hosting window root mode key ('grants'), or null outside a
   * hosted dock. Forwarded to the phil Edge as the turn's `pageContext`;
   * the Edge sanitizes it against the workspace atlas.
   */
  pageContext?: string | null;
  /**
   * The id of the record open in the hosting window (`grants:<id>` -> `<id>`),
   * or null. A pointer for entity deixis; the Edge sanitizes and never treats
   * it as a permission.
   */
  pageEntityId?: string | null;
  sourceContext?: Record<string, unknown> | null;
  /**
   * Internal retry counter for the auto-fired first-run onboarding interview
   * (`sourceContext.jobId === 'new_user_onboarding'`). 0 or absent on a fresh
   * send. Each automatic retry after a pre-model access rejection increments
   * it, and it stops at `FIRST_RUN_ACCESS_RETRY_LIMIT`. Not meant to be set
   * by callers.
   */
  firstRunRetryAttempt?: number;
  abortSignal?: AbortSignal | null;
  threadWorkspaceLabel?: string | null;
  bumpTabSignal?: (modeKey: string, delta?: number) => void;
  /** Latest thread snapshot for merging streamed assistant rows on finalize. */
  messagesRef?: MutableRefObject<PhilMessage[]>;
  /** Fires after the first assistant turn when the thread still needs an AI title. */
  onAutoTitleFirstTurn?: (
    conversationId: string,
    userMessage: string,
    assistantPreview: string,
  ) => void;
}
