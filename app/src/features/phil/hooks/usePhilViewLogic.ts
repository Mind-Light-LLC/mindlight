import {
  useState,
  useRef,
  useCallback,
  useEffect,
  type ChangeEvent,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { useProfile } from '@contexts/UserProfileContext';
import { uploadWorkspaceFile } from '@api';
import { classifyFolder } from '@lib/disciplines';
import { useAlertDialog } from '@components/ui/AlertDialog';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import { usePhilMemory } from './usePhilMemory';
import type { PhilConversationSummary, PhilMessage } from '../types';
import { usePhilConversations } from '@contexts/PhilConversationsContext';
import { conversationIdsToArchiveForActiveLimit } from '../components/chat-sidebar/chatSidebarUtils';
import { usePhilConversationBranching, type BranchApi } from './usePhilConversationBranching';
import { usePhilConversationSwitchEffect } from './usePhilConversationSwitchEffect';
import { usePhilBootstrap } from './usePhilBootstrap';
import { usePhilNetwork } from './usePhilNetwork';
import { useConversationAutoTitle } from './useConversationAutoTitle';
import { usePhilOpenPhilHandoffBridge } from './usePhilOpenPhilHandoffBridge';
import { usePhilAssistantRunProgress } from './usePhilAssistantRunProgress';
import { clearPhilHandoff, type PhilPendingHandoff } from './philHandoff';
import {
  usePhilHydrationRef,
  usePhilInputSetter,
  usePhilIsTypingSetter,
  usePhilMessagesSetter,
  usePhilStreamingIdxSetter,
  usePhilThinkingSetter,
  usePhilThinkingState,
} from '../contexts/PhilStateContext';
import type { NonprofitLite, UserLite } from './philViewLogicConstants';
import { usePhilPartnerComposerPreferences } from './usePhilPartnerComposerPreferences';
import { usePhilGreetingCallbacks } from './usePhilGreetingCallbacks';
import { handlePhilComposerFileChange } from './philViewComposerHandlers';
import { mergeAccountProfileIntoPhilRuntime } from './mergeAccountProfileIntoPhilRuntime';

export const usePhilViewLogic = (
  nonprofit: NonprofitLite,
  user: UserLite,
  {
    stickySourceContext = null,
  }: {
    stickySourceContext?: Record<string, unknown> | null;
  } = {},
) => {
  const alertDialog = useAlertDialog();
  const confirm = useConfirmDialog();
  const messagesRef = useRef<PhilMessage[]>([]);
  const inputRef = useRef('');

  const setMessages = usePhilMessagesSetter();
  const setInput = usePhilInputSetter();
  const setIsTyping = usePhilIsTypingSetter();
  const setThinkingState = usePhilThinkingSetter();
  const thinkingState = usePhilThinkingState();
  const setStreamingIdx = usePhilStreamingIdxSetter();
  // Survives PhilView remounts (lives in the hoisted PhilStateProvider). Lets the
  // conversation-switch effect tell a remount-for-the-same-thread apart from a real switch.
  const hydrationRef = usePhilHydrationRef();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const {
    conversations,
    setConversations,
    activeConversationId,
    setActiveConversationId,
    deleteConversation: contextDeleteConversation,
    renameConversation: contextRenameConversation,
    archiveConversation: contextArchiveConversation,
    toggleConversationPin: contextToggleConversationPin,
    setPhilWorkingConversationId,
  } = usePhilConversations();

  const activeConversationIdRef = useRef<string | null>(null);
  activeConversationIdRef.current = activeConversationId;

  usePhilAssistantRunProgress({
    conversationId: activeConversationId,
    enabled: thinkingState.isActive,
    setThinkingState,
  });

  const setConversationsTyped = setConversations as Dispatch<
    SetStateAction<PhilConversationSummary[]>
  >;

  const [attachment, setAttachment] = useState<File | null>(null);
  const attachmentRef = useRef<File | null>(null);
  attachmentRef.current = attachment;

  const { profile: accountProfileRow } = useProfile();

  const [lastDomain, setLastDomain] = useState<string | null>(null);
  const [assistantRuntime, setAssistantRuntime] = useState<unknown>(null);

  const { partnerSendBundleRef } = usePhilPartnerComposerPreferences();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const sendInFlightRef = useRef(false);
  const skipNextConversationSwitchHydrationRef = useRef(false);
  const pendingPhilHandoffRef = useRef<PhilPendingHandoff | null>(null);
  /**
   * Must start `null`, not `activeConversationId`. Otherwise when Phil mounts with a thread
   * already selected (e.g. user clicked a sidebar chat while on another tab), the conversation
   * switch effect sees prev === active and skips `loadConversation`, so the main panel stays on
   * bootstrap greeting / {@link PhilEmptyState} instead of the real transcript.
   */
  const prevConversationIdRef = useRef<string | null>(null);
  const hasLoadedHistoryRef = useRef(false);
  const [philBootstrapComplete, setPhilBootstrapComplete] = useState(false);
  const [skipPhilTabDraftRestore, setSkipPhilTabDraftRestore] = useState(false);

  const {
    persistMessages,
    conversationSaveFailure,
    retryConversationSave,
    resetPersistedId,
    loadAllConversations,
    loadConversation,
    branchConversation,
    updateConversationState,
  } = usePhilMemory(nonprofit?.id);

  const normalizeLoadedConversations = useCallback(
    async (rows: PhilConversationSummary[]) => {
      if (!rows.length) return rows;
      const overflow = conversationIdsToArchiveForActiveLimit(rows);
      for (const id of overflow) {
        await updateConversationState(id, { archivedAt: new Date().toISOString() });
      }
      if (overflow.length > 0) {
        const next = await loadAllConversations();
        return ((next || rows) as PhilConversationSummary[]) ?? rows;
      }
      return rows;
    },
    [loadAllConversations, updateConversationState],
  );

  const wrappedSetInput = useCallback(
    (update: SetStateAction<string>) => {
      setInput((prev) => {
        const next = typeof update === 'function' ? update(prev) : update;
        inputRef.current = next;
        return next;
      });
    },
    [setInput],
  );

  const revealMemoryDocumentInChat = useCallback(() => {
    setMessages((prev) => [
      ...prev.filter((message) => message.type !== 'memory-document'),
      {
        role: 'assistant',
        type: 'memory-document',
        content: 'Here is the canonical memory document Phil uses for this workspace.',
        memoryDocument: { version: 1, title: 'What Mind Light knows about us' },
        shouldType: false,
      },
    ]);
  }, [setMessages]);

  const { persistGreetingUsage, buildWelcomeMessage } = usePhilGreetingCallbacks({
    nonprofit,
    user,
    assistantRuntime,
    setAssistantRuntime,
  });

  useEffect(() => {
    if (!user?.id) return;
    setAssistantRuntime((prev) =>
      mergeAccountProfileIntoPhilRuntime(prev, user.id, accountProfileRow),
    );
  }, [user?.id, accountProfileRow, setAssistantRuntime]);

  const { applyAutoTitle } = useConversationAutoTitle();
  const handleAutoTitleFirstTurn = useCallback(
    (conversationId: string, userMessage: string, assistantPreview: string) => {
      void applyAutoTitle(conversationId, userMessage, nonprofit?.id, assistantPreview);
    },
    [applyAutoTitle, nonprofit?.id],
  );

  const { handleSend, clearQueue } = usePhilNetwork({
    setMessages,
    setIsTyping,
    setThinkingState,
    nonprofit,
    user,
    conversations: conversations as PhilConversationSummary[],
    setConversations: setConversationsTyped,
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
    stickySourceContext,
    setAttachment,
    partnerSendBundleRef,
    archiveConversation: contextArchiveConversation,
    onAutoTitleFirstTurn: handleAutoTitleFirstTurn,
  });

  usePhilBootstrap({
    nonprofitId: nonprofit?.id,
    hasLoadedHistoryRef,
    pendingPhilHandoffRef,
    setInput: wrappedSetInput,
    setLastDomain,
    setConversations: setConversationsTyped,
    setActiveConversationId,
    setMessages,
    setAssistantRuntime,
    setPhilBootstrapComplete,
    setSkipPhilTabDraftRestore,
    loadAllConversations: loadAllConversations as () => Promise<PhilConversationSummary[]>,
    normalizeLoadedConversations,
    activeConversationIdRef,
  });

  usePhilOpenPhilHandoffBridge({
    philBootstrapComplete,
    pendingPhilHandoffRef,
    inputRef,
    handleSend,
    setLastDomain,
    setSkipPhilTabDraftRestore,
    wrappedSetInput,
    setAttachment,
  });

  const { handleRewindFromMessage, handleUndoLastTurn } = usePhilConversationBranching({
    activeConversationId,
    conversations: conversations as PhilConversationSummary[],
    assistantRuntime,
    userId: user?.id,
    branchConversation: branchConversation as unknown as BranchApi,
    clearQueue,
    setConversationsTyped,
    setActiveConversationId,
    setMessages,
    messagesRef,
    archiveConversation: contextArchiveConversation,
  });

  usePhilConversationSwitchEffect({
    activeConversationId,
    nonprofit,
    hasLoadedHistoryRef,
    prevConversationIdRef,
    hydrationRef,
    skipNextConversationSwitchHydrationRef,
    sendInFlightRef,
    setInput: wrappedSetInput,
    setAttachment,
    setThinkingState,
    setStreamingIdx,
    setIsTyping,
    clearQueue,
    loadConversation,
    resetPersistedId,
    setMessages,
    setAssistantRuntime,
    assistantRuntime,
    buildWelcomeMessage,
    persistGreetingUsage,
  });

  const handleFileChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const accepted = handlePhilComposerFileChange(e, setAttachment, (message) =>
        alertDialog({ title: 'Attachment not supported', message, variant: 'warning' }),
      );
      if (!accepted) return;

      const wantToSave = await confirm({
        title: 'Save to workspace?',
        message: 'Do you want to save this file to your workspace files?',
        confirmLabel: 'Save',
        variant: 'info',
      });
      if (wantToSave && nonprofit?.id) {
        try {
          const path = classifyFolder({ assistantKey: lastDomain });
          const result = await uploadWorkspaceFile({
            nonprofitId: nonprofit.id,
            file,
            source: 'phil_chat',
            // classifyFolder returns null when the producing skill implies
            // nothing, and null is kept rather than defaulted.
            discipline: path?.discipline ?? null,
            folder: path?.folder ?? null,
          });
          if (result.error) {
            console.error('Failed to save to workspace files:', result.error);
            await alertDialog({
              title: 'Save failed',
              message: 'Could not save file to workspace: ' + result.error.message,
              variant: 'error',
            });
          } else {
            await alertDialog({
              title: 'Saved',
              message: 'File saved to workspace files successfully!',
              variant: 'success',
            });
          }
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          console.error('Upload error:', err);
          await alertDialog({
            title: 'Upload failed',
            message: 'Upload failed: ' + message,
            variant: 'error',
          });
        }
      }
    },
    [setAttachment, nonprofit?.id, lastDomain, alertDialog, confirm],
  );

  const activeConvoSummary = conversations.find((c) => c.id === activeConversationId);
  const isReadOnlySharedThread = Boolean(
    user?.id && activeConvoSummary?.ownerUserId && activeConvoSummary.ownerUserId !== user.id,
  );

  return {
    sidebarCollapsed,
    setSidebarCollapsed,
    conversations,
    setConversations,
    activeConversationId,
    setActiveConversationId,
    messagesRef,
    attachment,
    setAttachment,
    lastDomain,
    setLastDomain,
    fileInputRef,
    scrollRef,
    textareaRef,
    assistantRuntime,
    handleFileChange,
    handleSend,
    wrappedSetInput,
    handleNewConversation: () => {
      clearPhilHandoff();
      setActiveConversationId(null);
    },
    handleDeleteConversation: contextDeleteConversation,
    handleRenameConversation: contextRenameConversation,
    handleArchiveConversation: contextArchiveConversation,
    handleToggleConversationPin: contextToggleConversationPin,
    handleUndoLastTurn,
    handleRewindFromMessage,
    revealMemoryDocumentInChat,
    isReadOnlySharedThread,
    philBootstrapComplete,
    skipPhilTabDraftRestore,
    persistMessages,
    conversationSaveFailure,
    retryConversationSave,
    sendInFlightRef,
    skipNextConversationSwitchHydrationRef,
    setPhilWorkingConversationId,
  };
};
