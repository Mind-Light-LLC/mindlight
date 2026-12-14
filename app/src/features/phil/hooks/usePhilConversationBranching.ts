import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { mergeConversationListWithOptimisticArchive } from '../components/chat-sidebar/chatSidebarUtils';
import {
  extractPhilWorkflowTraceLabelsFromMessages,
  formatPhilConversationPreviewSnippet,
} from '../utils/philSidebarPreview';
import type { PhilConversationSummary, PhilMessage } from '../types';

export type BranchApi = (args: {
  conversationId: string;
  messageIndex: number;
  branchLabel: string;
  modeKey: string;
}) => Promise<{
  error?: unknown;
  data?: {
    id: string;
    session_title?: string | null;
    updated_at?: string | null;
    mode_key?: string | null;
    last_job_status?: string | null;
    branch_label?: string | null;
    branched_from_conversation_id?: string | null;
    branched_from_message_index?: number | null;
    archived_at?: string | null;
    pinned_at?: string | null;
    workspace_label?: string | null;
    messages?: PhilMessage[];
  };
}>;

export function usePhilConversationBranching({
  activeConversationId,
  conversations,
  assistantRuntime,
  userId,
  branchConversation,
  clearQueue,
  setConversationsTyped,
  setActiveConversationId,
  setMessages,
  messagesRef,
  archiveConversation,
}: {
  activeConversationId: string | null;
  conversations: PhilConversationSummary[];
  assistantRuntime: unknown;
  userId: string | undefined;
  branchConversation: BranchApi;
  clearQueue: () => void;
  setConversationsTyped: Dispatch<SetStateAction<PhilConversationSummary[]>>;
  setActiveConversationId: Dispatch<SetStateAction<string | null>>;
  setMessages: (u: SetStateAction<PhilMessage[]>) => void;
  messagesRef: MutableRefObject<PhilMessage[]>;
  archiveConversation?: (id: string, archived: boolean) => Promise<void>;
}) {
  const handleRewindFromMessage = useCallback(
    async (messageIndex: number) => {
      if (!activeConversationId) return;
      const branchResult = await branchConversation({
        conversationId: activeConversationId,
        messageIndex,
        branchLabel: `Retry from ${new Date().toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
        })}`,
        modeKey:
          conversations.find((conversation) => conversation.id === activeConversationId)?.modeKey ||
          (assistantRuntime as { conversation?: { mode_key?: string } } | null)?.conversation
            ?.mode_key ||
          'phil',
      });

      const data = branchResult?.data;
      if (branchResult?.error || !data) return;

      clearQueue();

      const branchedPreviewRaw =
        [...(data.messages || [])].reverse().find((message) => message.role === 'user')?.content ||
        '';
      const branchedPreview = formatPhilConversationPreviewSnippet(String(branchedPreviewRaw));
      const workflowTraceLabels = extractPhilWorkflowTraceLabelsFromMessages(data.messages || []);

      setConversationsTyped((current) => {
        const merged: PhilConversationSummary[] = [
          {
            id: data.id,
            title: data.session_title || 'Retry conversation',
            date: data.updated_at || new Date().toISOString(),
            preview: branchedPreview,
            previewLastRole: 'user',
            modeKey: data.mode_key || 'phil',
            lastJobStatus: data.last_job_status || 'rewound',
            workflowTraceLabels: workflowTraceLabels.length > 0 ? workflowTraceLabels : null,
            branchLabel: data.branch_label || null,
            branchedFromConversationId: data.branched_from_conversation_id || null,
            branchedFromMessageIndex: data.branched_from_message_index ?? null,
            archivedAt: data.archived_at || null,
            pinnedAt: data.pinned_at || null,
            workspaceLabel: data.workspace_label ?? null,
            ownerUserId: userId ?? null,
            sharedWithOrg: false,
          },
          ...current,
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
      setActiveConversationId(data.id);
      setMessages(
        (data.messages || []).map((message) => ({
          ...message,
          shouldType: false,
        })),
      );
    },
    [
      activeConversationId,
      assistantRuntime,
      branchConversation,
      clearQueue,
      conversations,
      setActiveConversationId,
      setConversationsTyped,
      setMessages,
      userId,
      archiveConversation,
    ],
  );

  const handleUndoLastTurn = useCallback(() => {
    const msgs = messagesRef.current;
    const lastUserIndex = [...msgs].map((message) => message.role).lastIndexOf('user');
    if (lastUserIndex === -1) return;
    void handleRewindFromMessage(lastUserIndex);
  }, [handleRewindFromMessage, messagesRef]);

  return { handleRewindFromMessage, handleUndoLastTurn };
}
