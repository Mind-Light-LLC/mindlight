import api from '@api/client';
import {
  PHIL_CONVERSATIONS_SELECT_LEGACY,
  isPostgrestSchemaCacheError,
  listPhilConversationsPrimary,
  normalizeConversationRow,
  runPhilConversationWrite,
} from './conversationHelpers';
import type { IntelligenceApiGetter } from './intelligenceApiTypes';

export function intelligenceApiMethodsPart3(_get: IntelligenceApiGetter) {
  return {
    // ── Conversation Persistence ────────────────────────────────────────

    /**
     * Load a saved conversation for a specific assistant tab.
     * Returns the conversation thread or null if none exists.
     */
    loadConversation: async (nonprofitId: string, userId: string, assistantKey: string) => {
      const primary = await api.supabase
        .from('phil_conversations')
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .eq('user_id', userId)
        .eq('assistant_key', assistantKey)
        .is('archived_at', null)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!primary.error && primary.data) {
        return { data: normalizeConversationRow(primary.data, assistantKey), error: null };
      }

      const legacy = await api.supabase
        .from('assistant_conversations')
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .eq('user_id', userId)
        .eq('assistant_key', assistantKey)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (legacy.error || !legacy.data) {
        return { data: null, error: legacy.error || primary.error };
      }

      return {
        data: normalizeConversationRow(legacy.data, assistantKey),
        error: null,
      };
    },

    listConversations: async (nonprofitId: string, userId: string, assistantKey = 'phil') => {
      let primary = await listPhilConversationsPrimary({
        nonprofitId,
        userId,
        assistantKey,
      });

      if (primary.error && isPostgrestSchemaCacheError(primary.error)) {
        const legacyConversations = await api.supabase
          .from('phil_conversations')
          .select(PHIL_CONVERSATIONS_SELECT_LEGACY)
          .eq('nonprofit_id', nonprofitId)
          .eq('assistant_key', assistantKey)
          .eq('user_id', userId)
          .order('updated_at', { ascending: false });
        primary = legacyConversations as typeof primary;
      }

      if (!primary.error && (primary.data || []).length > 0) {
        return {
          data: (primary.data || []).map((row: any) => normalizeConversationRow(row, assistantKey)),
          error: null,
        };
      }

      const legacy = await api.supabase
        .from('assistant_conversations')
        .select('id, title, updated_at, messages, assistant_key')
        .eq('nonprofit_id', nonprofitId)
        .eq('user_id', userId)
        .eq('assistant_key', assistantKey)
        .order('updated_at', { ascending: false });

      return {
        data: (legacy.data || []).map((row: any) => normalizeConversationRow(row, assistantKey)),
        error: legacy.error,
      };
    },

    getConversationById: async (conversationId: string) => {
      const primary = await api.supabase
        .from('phil_conversations')
        .select('*')
        .eq('id', conversationId)
        .maybeSingle();

      if (!primary.error && primary.data) {
        return { data: normalizeConversationRow(primary.data), error: null };
      }

      const legacy = await api.supabase
        .from('assistant_conversations')
        .select('*')
        .eq('id', conversationId)
        .maybeSingle();

      if (legacy.error || !legacy.data) {
        return { data: null, error: legacy.error || primary.error };
      }

      return {
        data: normalizeConversationRow(legacy.data),
        error: null,
      };
    },

    /**
     * Save/update a conversation for a specific assistant tab.
     * Uses upsert so it creates or updates the existing thread.
     */
    saveConversation: async (
      nonprofitId: string,
      userId: string,
      assistantKey: string,
      messages: any[],
      options: Record<string, unknown> = {},
    ) => {
      const supabase = api.supabase;

      let existingId = options.conversationId as string | undefined;

      if (!existingId) {
        const existing = await supabase
          .from('phil_conversations')
          .select('id')
          .eq('nonprofit_id', nonprofitId)
          .eq('user_id', userId)
          .eq('assistant_key', assistantKey)
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (existing.data?.id) {
          existingId = existing.data.id;
        }
      }

      const conversationPayload: any = {
        nonprofit_id: nonprofitId,
        user_id: userId,
        assistant_key: assistantKey,
        messages,
        session_title: options.sessionTitle || options.title || 'Conversation',
        working_summary: options.workingSummary || {},
        status: options.status || 'active',
        mode_key: options.modeKey || assistantKey || 'phil',
        last_job_status: options.lastJobStatus || null,
      };

      if (options.conversationId) {
        conversationPayload.id = options.conversationId;
      }

      if (options.currentTaskId !== undefined) {
        conversationPayload.current_task_id = options.currentTaskId || null;
      }

      if (options.branchedFromConversationId !== undefined) {
        conversationPayload.branched_from_conversation_id =
          options.branchedFromConversationId || null;
      }

      if (options.branchedFromMessageIndex !== undefined) {
        conversationPayload.branched_from_message_index =
          typeof options.branchedFromMessageIndex === 'number'
            ? options.branchedFromMessageIndex
            : null;
      }

      if (options.branchLabel !== undefined) {
        conversationPayload.branch_label = options.branchLabel || null;
      }

      if (options.archivedAt !== undefined) {
        conversationPayload.archived_at = options.archivedAt || null;
      }

      if (options.pinnedAt !== undefined) {
        conversationPayload.pinned_at = options.pinnedAt || null;
      }

      if (options.workspaceLabel !== undefined) {
        conversationPayload.workspace_label = options.workspaceLabel || null;
      }

      const primary = await runPhilConversationWrite({
        existingId,
        payload: conversationPayload,
      });

      if (primary.error) {
        return { data: null, error: primary.error };
      }

      const legacy = await supabase.from('assistant_conversations').upsert(
        {
          id: primary.data.id,
          nonprofit_id: nonprofitId,
          user_id: userId,
          assistant_key: assistantKey,
          title: options.sessionTitle || options.title || 'Conversation',
          messages,
          message_count: messages.length,
          memory_summary: options.memorySummary || null,
        },
        { onConflict: 'id' },
      );

      // The legacy mirror is load-bearing for fallback readers and the org
      // data export; a silent failure here leaves the legacy store diverged
      // from the primary. Surface + log the error (mirroring the primary
      // write's error shape) so the existing save-guard retry in usePhilMemory
      // can cover this half of the dual-write.
      if (legacy.error) {
        console.error(
          '[phil] failed to mirror conversation to assistant_conversations:',
          legacy.error,
        );
        return { data: null, error: legacy.error };
      }

      return { data: normalizeConversationRow(primary.data, assistantKey), error: null };
    },
  };
}
