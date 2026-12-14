import {
  useCallback,
  useEffect,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import { useMessageQueue } from './useMessageQueue';
import { executeSend } from './philSendHandler';
import {
  isPhilPlaceholderConversationTitle,
  sidebarPreviewText,
  summarizeFirstConversationAction,
} from './philSendConversationState';
import { mergeConversationListWithOptimisticArchive } from '../components/chat-sidebar/chatSidebarUtils';
import { usePhilChatDispatch } from '../contexts/PhilStateContext';
import { usePhilHostWorkspace } from '../contexts/PhilHostWorkspaceContext';
import { useWorkspacePhilSignals } from '../contexts/WorkspacePhilSignalsContext';
import type {
  PhilApproverMention,
  PhilConversationSummary,
  PhilMessage,
  PhilThinkingState,
} from '../types';
import type { PhilPendingHandoff } from './philHandoff';

type AssistantRuntime = unknown;

export type PhilSendOptions = {
  sourceContext?: Record<string, unknown> | null;
  modeKey?: string | null;
  promptOverride?: string | null;
  attachmentOverride?: File | null;
  approvers?: PhilApproverMention[] | null;
};

type PendingHandoff = PhilPendingHandoff | null;

export type UsePhilNetworkParams = {
  setMessages: (update: SetStateAction<PhilMessage[]>) => void;
  setIsTyping: (value: boolean) => void;
  setThinkingState: (update: SetStateAction<PhilThinkingState>) => void;
  nonprofit: { id?: string; name?: string | null } | null | undefined;
  user: { id?: string } | null | undefined;
  conversations: PhilConversationSummary[];
  setConversations: Dispatch<SetStateAction<PhilConversationSummary[]>>;
  activeConversationId: string | null;
  setActiveConversationId: Dispatch<SetStateAction<string | null>>;
  lastDomain: string | null;
  assistantRuntime: AssistantRuntime;
  setAssistantRuntime: Dispatch<SetStateAction<AssistantRuntime>>;
  persistMessages: (
    msgs: PhilMessage[],
    activeId: string | null,
    title: string | null,
    options?: Record<string, unknown>,
  ) => Promise<{ error: Error | null }>;
  messagesRef: MutableRefObject<PhilMessage[]>;
  inputRef: MutableRefObject<string>;
  attachmentRef: MutableRefObject<File | null>;
  sendInFlightRef: MutableRefObject<boolean>;
  pendingPhilHandoffRef: MutableRefObject<PendingHandoff>;
  stickySourceContext?: Record<string, unknown> | null;
  setAttachment: Dispatch<SetStateAction<File | null>>;
  /** Candid + News flags for each send (read each tick from `.current`). */
  partnerSendBundleRef?: MutableRefObject<{
    activePartnerPlugins: string[];
    candidIncludeNews: boolean;
  }>;
  archiveConversation?: (id: string, archived: boolean) => Promise<void>;
  /**
   * Fired after the first assistant turn when the thread still needs an AI title.
   * Fire-and-forget: failures must never block or surface in the send path.
   */
  onAutoTitleFirstTurn?: (
    conversationId: string,
    userMessage: string,
    assistantPreview: string,
  ) => void;
};

function mergeSourceWithCandidNews(
  base: Record<string, unknown> | null,
  candidIncludeNews: boolean,
  hasCandid: boolean,
): Record<string, unknown> | null {
  if (!hasCandid || !candidIncludeNews) {
    return base;
  }
  if (base) {
    return { ...base, candidIncludeNews: true };
  }
  return { candidIncludeNews: true };
}

export function usePhilNetwork({
  setMessages,
  setIsTyping,
  setThinkingState,
  nonprofit,
  user,
  conversations,
  setConversations,
  activeConversationId,
  setActiveConversationId,
  lastDomain,
  assistantRuntime,
  setAssistantRuntime,
  persistMessages,
  messagesRef,
  inputRef,
  attachmentRef,
  sendInFlightRef,
  pendingPhilHandoffRef,
  stickySourceContext = null,
  setAttachment,
  partnerSendBundleRef,
  archiveConversation,
  onAutoTitleFirstTurn,
}: UsePhilNetworkParams) {
  const dispatch = usePhilChatDispatch();
  // The dock's hosting window (null on the dedicated Phil tab); rides each send
  // as the turn's pageContext (+ pageEntityId when a record is open) so Phil
  // can situate "here" / "this page" and resolve "this one" to the record.
  const hostWorkspace = usePhilHostWorkspace();
  const { bumpTabSignal } = useWorkspacePhilSignals();
  const { enqueue, clearQueue, isProcessing, queueLength } = useMessageQueue();

  useEffect(() => {
    dispatch({ type: 'IS_QUEUE_PROCESSING', value: isProcessing });
  }, [dispatch, isProcessing]);

  useEffect(() => {
    dispatch({ type: 'QUEUE_LENGTH', value: queueLength });
  }, [dispatch, queueLength]);

  const handleSend = useCallback(
    (sendOptions: PhilSendOptions = {}) => {
      const nextPrompt = sendOptions.promptOverride ?? inputRef.current;
      const nextAttachment = sendOptions.attachmentOverride ?? attachmentRef.current;
      const nextApprovers =
        Array.isArray(sendOptions.approvers) && sendOptions.approvers.length > 0
          ? sendOptions.approvers
          : null;
      if (!nextPrompt.trim() && !nextAttachment && !nextApprovers) return;

      const activeSummary = conversations.find((c) => c.id === activeConversationId);
      const isForeignSharedThread = Boolean(
        user?.id && activeSummary?.ownerUserId && activeSummary.ownerUserId !== user.id,
      );
      if (isForeignSharedThread) return;

      let convId = activeConversationId;
      const threadWorkspaceLabel = convId
        ? (conversations.find((c) => c.id === convId)?.workspaceLabel ?? null)
        : null;

      const userMessage =
        nextPrompt.trim() ||
        (nextApprovers
          ? `Route outbound message for approval to ${nextApprovers.map((a) => a.name).join(', ')}.`
          : 'Uploaded a file.');
      const sentAttachment = nextAttachment;
      const initialSourceContext = (sendOptions.sourceContext ??
        pendingPhilHandoffRef.current?.sourceContext ??
        stickySourceContext ??
        null) as Record<string, unknown> | null;
      const initialActionTitle = summarizeFirstConversationAction({
        userMessage: nextPrompt,
        sourceContext: initialSourceContext,
        attachmentName: nextAttachment?.name ?? null,
        approverNames: nextApprovers?.map((a) => a.name) ?? null,
      });
      const initialPreview = sidebarPreviewText(userMessage);

      if (!convId) {
        sendInFlightRef.current = true;
        const newId = crypto.randomUUID();
        setConversations((prev) => {
          const merged = [
            {
              id: newId,
              title: initialActionTitle,
              date: new Date().toISOString(),
              preview: initialPreview,
              previewLastRole: 'user',
              modeKey: lastDomain || 'phil',
              pinnedAt: null,
              archivedAt: null,
              workspaceLabel: threadWorkspaceLabel,
              ownerUserId: user?.id ?? null,
              sharedWithOrg: false,
            } as PhilConversationSummary,
            ...prev,
          ];
          const { next, archivedIds } = mergeConversationListWithOptimisticArchive(merged);
          if (archivedIds.length > 0 && archiveConversation) {
            queueMicrotask(async () => {
              for (const id of archivedIds) {
                await archiveConversation(id, true);
              }
            });
          }
          return next;
        });
        setActiveConversationId(newId);
        convId = newId;
      } else if (isPhilPlaceholderConversationTitle(activeSummary?.title)) {
        const targetConvId = convId;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId && isPhilPlaceholderConversationTitle(c.title)
              ? {
                  ...c,
                  title: initialActionTitle,
                  preview: c.preview || initialPreview,
                  previewLastRole: c.previewLastRole ?? 'user',
                }
              : c,
          ),
        );
      }

      // Optimistic synchronous update for snap-to-chat bubble speed
      const newUserMessage: PhilMessage = {
        role: 'user',
        content: userMessage,
        attachment: sentAttachment,
        ...(nextApprovers ? { approvers: nextApprovers } : {}),
      };
      setMessages((prev) => [...prev, newUserMessage]);
      setIsTyping(true);

      dispatch({ type: 'INPUT', update: '' });
      setAttachment(null);

      enqueue(async (abortSignal) => {
        const ph = pendingPhilHandoffRef.current;
        pendingPhilHandoffRef.current = null;

        const runtime = assistantRuntime as { conversation?: { mode_key?: string | null } } | null;

        const pb = partnerSendBundleRef?.current;
        const overlay = (sendOptions.sourceContext ?? ph?.sourceContext ?? null) as Record<
          string,
          unknown
        > | null;
        const baseSource = (
          stickySourceContext
            ? overlay
              ? { ...stickySourceContext, ...overlay }
              : stickySourceContext
            : overlay
        ) as Record<string, unknown> | null;
        const hasCandid = Boolean(pb?.activePartnerPlugins?.includes('candid'));
        const sourceContext = mergeSourceWithCandidNews(
          baseSource,
          Boolean(pb?.candidIncludeNews),
          hasCandid,
        );
        await executeSend({
          userMessage,
          sentAttachment,
          currentMessages: messagesRef.current,
          nonprofit,
          user,
          assistantRuntime,
          setMessages,
          setIsTyping,
          setThinkingState,
          setAssistantRuntime,
          persistMessages,
          activeConversationId: convId,
          setConversations,
          modeKey: sendOptions.modeKey ?? (lastDomain || runtime?.conversation?.mode_key || 'phil'),
          // The FULL address, not the root. The Edge reduces it to the root for
          // the window sentence exactly as before, and additionally resolves the
          // SECTION from it, so a turn sent from the Segments board says so.
          // Falls back to the root when a host supplies no address.
          pageContext: hostWorkspace?.surfaceId || hostWorkspace?.modeKey || null,
          pageEntityId: hostWorkspace?.entityId ?? null,
          sourceContext,
          threadWorkspaceLabel,
          abortSignal,
          bumpTabSignal,
          messagesRef,
          onAutoTitleFirstTurn,
        });

        sendInFlightRef.current = false;
      });
    },
    [
      activeConversationId,
      assistantRuntime,
      attachmentRef,
      hostWorkspace,
      stickySourceContext,
      conversations,
      dispatch,
      enqueue,
      inputRef,
      lastDomain,
      messagesRef,
      nonprofit,
      pendingPhilHandoffRef,
      persistMessages,
      partnerSendBundleRef,
      sendInFlightRef,
      setActiveConversationId,
      setAssistantRuntime,
      setAttachment,
      setConversations,
      setIsTyping,
      setMessages,
      setThinkingState,
      user,
      archiveConversation,
      bumpTabSignal,
      onAutoTitleFirstTurn,
    ],
  );

  return { handleSend, enqueue, clearQueue, queueLength, isProcessing };
}
