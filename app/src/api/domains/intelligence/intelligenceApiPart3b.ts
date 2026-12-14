import api from '@api/client';
import {
  normalizeConversationRow,
  runPhilConversationInsert,
  runPhilConversationUpdate,
} from './conversationHelpers';
import { UNIFIED_PHIL_ASSISTANT_KEY } from '@lib/philConstants';
import type { IntelligenceApiGetter } from './intelligenceApiTypes';

export function intelligenceApiMethodsPart3b(get: IntelligenceApiGetter) {
  return {
    /**
     * Clear a conversation thread for a specific assistant.
     */
    clearConversation: async (nonprofitId: string, userId: string, assistantKey: string) => {
      const result = await get().loadConversation(nonprofitId, userId, assistantKey);
      if (result.data?.id) {
        const { error } = await api.supabase
          .from('phil_conversations')
          .update({ messages: [], working_summary: {}, current_task_id: null })
          .eq('id', result.data.id);
        if (error) return { data: null, error };

        await api.supabase
          .from('assistant_conversations')
          .update({ messages: [], message_count: 0, memory_summary: null })
          .eq('id', result.data.id);
      }
      return { data: null, error: null };
    },

    deleteConversation: async (conversationId: string) => {
      const [primary, legacy] = await Promise.all([
        api.supabase.from('phil_conversations').delete().eq('id', conversationId),
        api.supabase.from('assistant_conversations').delete().eq('id', conversationId),
      ]);

      return { data: null, error: primary.error || legacy.error || null };
    },

    /**
     * Delete every conversation the user owns for one assistant on one nonprofit.
     *
     * Reuses the same delete semantics as `deleteConversation` but scopes the
     * bulk delete to `nonprofit_id` + `user_id` + `assistant_key` so it can
     * never touch another org's or another user's threads. RLS on
     * `phil_conversations` / `assistant_conversations` is defense in depth; the
     * explicit filters are the contract. One round-trip per table rather than
     * one per conversation.
     */
    clearAllConversations: async (
      nonprofitId: string,
      userId: string,
      assistantKey = UNIFIED_PHIL_ASSISTANT_KEY,
    ) => {
      const [primary, legacy] = await Promise.all([
        api.supabase
          .from('phil_conversations')
          .delete()
          .eq('nonprofit_id', nonprofitId)
          .eq('user_id', userId)
          .eq('assistant_key', assistantKey),
        api.supabase
          .from('assistant_conversations')
          .delete()
          .eq('nonprofit_id', nonprofitId)
          .eq('user_id', userId)
          .eq('assistant_key', assistantKey),
      ]);

      return { data: null, error: primary.error || legacy.error || null };
    },

    updateConversationTitle: async (conversationId: string, title: string) => {
      const [primary, legacy] = await Promise.all([
        api.supabase
          .from('phil_conversations')
          .update({ session_title: title })
          .eq('id', conversationId),
        api.supabase.from('assistant_conversations').update({ title }).eq('id', conversationId),
      ]);

      return { data: null, error: primary.error || legacy.error || null };
    },

    updateConversationState: async (conversationId: string, payload: Record<string, unknown>) => {
      const nextPhilPayload: Record<string, unknown> = {};
      if (payload.sessionTitle !== undefined) nextPhilPayload.session_title = payload.sessionTitle;
      if (payload.modeKey !== undefined) nextPhilPayload.mode_key = payload.modeKey;
      if (payload.lastJobStatus !== undefined)
        nextPhilPayload.last_job_status = payload.lastJobStatus;
      if (payload.archivedAt !== undefined) nextPhilPayload.archived_at = payload.archivedAt;
      if (payload.pinnedAt !== undefined) nextPhilPayload.pinned_at = payload.pinnedAt;
      if (payload.branchLabel !== undefined) nextPhilPayload.branch_label = payload.branchLabel;
      if (payload.workspaceLabel !== undefined) {
        nextPhilPayload.workspace_label = payload.workspaceLabel || null;
      }
      if (payload.sharedWithOrg !== undefined) {
        nextPhilPayload.shared_with_org_at = payload.sharedWithOrg
          ? new Date().toISOString()
          : null;
      }

      const nextLegacyPayload: Record<string, unknown> = {};
      if (payload.sessionTitle !== undefined) nextLegacyPayload.title = payload.sessionTitle;

      const [primary, legacy] = await Promise.all([
        Object.keys(nextPhilPayload).length > 0
          ? runPhilConversationUpdate({
              conversationId,
              payload: nextPhilPayload,
            })
          : Promise.resolve({ data: null, error: null }),
        Object.keys(nextLegacyPayload).length > 0
          ? await api.supabase
              .from('assistant_conversations')
              .update(nextLegacyPayload)
              .eq('id', conversationId)
          : { error: null },
      ]);

      return {
        data: primary.data ? normalizeConversationRow(primary.data) : null,
        error: primary.error || legacy.error || null,
      };
    },

    branchConversation: async ({
      conversationId,
      messageIndex,
      branchLabel,
      modeKey,
    }: {
      conversationId: string;
      messageIndex: number;
      branchLabel?: string | null;
      modeKey?: string | null;
    }) => {
      const source = await get().getConversationById(conversationId);
      if (source.error || !source.data) {
        return { data: null, error: source.error || new Error('Conversation not found') };
      }

      const sourceMessages = Array.isArray(source.data.messages) ? source.data.messages : [];
      const branchedMessages = sourceMessages.slice(0, Math.max(0, messageIndex + 1));
      const userTurns = branchedMessages.filter((message: any) => message.role === 'user');
      const assistantTurns = branchedMessages.filter(
        (message: any) => message.role === 'assistant',
      );
      const titleBase = source.data.session_title || 'Conversation';
      const finalBranchLabel = branchLabel || `${titleBase} (retry)`;

      const insertPayload: Record<string, unknown> = {
        nonprofit_id: source.data.nonprofit_id,
        user_id: source.data.user_id,
        assistant_key: source.data.assistant_key || UNIFIED_PHIL_ASSISTANT_KEY,
        messages: branchedMessages,
        session_title: finalBranchLabel,
        status: 'active',
        current_task_id: null,
        working_summary: {
          lastUserMessage: userTurns[userTurns.length - 1]?.content || null,
          lastAssistantMessage: assistantTurns[assistantTurns.length - 1]?.content || null,
          // Null, not a copy of the last user message: see usePhilMemory.
          summary: null,
        },
        mode_key: modeKey || source.data.mode_key || source.data.assistant_key || 'phil',
        last_job_status: 'rewound',
        branched_from_conversation_id: conversationId,
        branched_from_message_index: messageIndex,
        branch_label: finalBranchLabel,
        workspace_label: source.data.workspace_label || null,
      };

      const created = await runPhilConversationInsert(insertPayload);

      if (created.error || !created.data) {
        return { data: null, error: created.error || new Error('Failed to branch conversation') };
      }

      await api.supabase.from('assistant_conversations').insert({
        id: created.data.id,
        nonprofit_id: created.data.nonprofit_id,
        user_id: created.data.user_id,
        assistant_key: created.data.assistant_key,
        title: finalBranchLabel,
        messages: branchedMessages,
        message_count: branchedMessages.length,
        memory_summary: userTurns[userTurns.length - 1]?.content || null,
      });

      return {
        data: normalizeConversationRow(created.data, created.data.assistant_key),
        error: null,
      };
    },
  };
}
