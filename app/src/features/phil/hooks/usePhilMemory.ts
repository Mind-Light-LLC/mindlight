/**
 * usePhilMemory: handles conversation persistence and history loading.
 * Saves messages to assistant_conversations through the save guard, which
 * retries once and surfaces a failed save to the chat. Client-side memory
 * consolidation was retired in the Phil cutover; the server owns working
 * memory now (supabase/functions/_shared/philWorkingMemory.ts).
 */
import { useState, useCallback, useRef } from 'react';
import { intelligenceApi } from '../../../api';
import { getSessionUserAuth, getUserAuth } from '@api/domains/auth';
import { serializePhilMessageForStorage } from '../utils/philMessageSerialization';
import {
  isConversationTitlePlaceholder,
  NEW_CONVERSATION_PLACEHOLDER_TITLE,
} from '../constants/conversationTitles';
import { summarizeFirstConversationAction } from '../utils/firstActionConversationTitle';
import {
  extractPhilWorkflowTraceLabelsFromMessages,
  formatPhilConversationPreviewSnippet,
} from '../utils/philSidebarPreview';
import {
  getPhilConversationHydrationCache,
  setPhilConversationHydrationCache,
} from '../utils/philConversationHydrationCache';
import { loadHydratedPhilConversationMessages } from './loadHydratedPhilConversationMessages';
import { usePhilConversationSaveGuard } from './usePhilConversationSaveGuard';

type PreviewMeta = { preview: string; previewLastRole: 'user' | 'assistant' | null };

const getLatestPreviewMeta = (messages: unknown[] = []): PreviewMeta => {
  const latestMeaningful = [...messages].reverse().find((message) => {
    const m = message as {
      role?: string;
      type?: string;
      content?: unknown;
    };
    return (
      (m.role === 'user' || m.role === 'assistant') &&
      m.type !== 'job-window' &&
      m.type !== 'system-note' &&
      typeof m.content === 'string' &&
      String(m.content).trim().length > 0
    );
  }) as { role?: string; content?: string } | undefined;

  const previewLastRole =
    latestMeaningful?.role === 'user' || latestMeaningful?.role === 'assistant'
      ? latestMeaningful.role
      : null;

  return {
    preview: latestMeaningful?.content?.trim() ? String(latestMeaningful.content) : '',
    previewLastRole,
  };
};

const resolveLoadedConversationTitle = (rawTitle: string, messages: unknown[] = []): string => {
  if (!isConversationTitlePlaceholder(rawTitle)) return rawTitle;
  const firstUser = messages.find((message) => {
    const m = message as {
      role?: string;
      content?: unknown;
      attachment?: { name?: string } | null;
    };
    return (
      m.role === 'user' &&
      ((typeof m.content === 'string' && m.content.trim().length > 0) ||
        Boolean(m.attachment?.name))
    );
  }) as { content?: string; attachment?: { name?: string } | null } | undefined;
  if (!firstUser) return NEW_CONVERSATION_PLACEHOLDER_TITLE;
  return summarizeFirstConversationAction({
    userMessage: typeof firstUser.content === 'string' ? firstUser.content : null,
    attachmentName:
      typeof firstUser.attachment?.name === 'string' ? firstUser.attachment.name : null,
  });
};

const readSessionUser = async () => {
  const res =
    typeof getSessionUserAuth === 'function' ? await getSessionUserAuth() : await getUserAuth();
  return res.data?.user ?? null;
};

export const usePhilMemory = (nonprofitId: string | undefined | null) => {
  const persistedConvoId = useRef<string | null>(null);
  const knownTitlesRef = useRef<Map<string, string>>(new Map());
  const [loadedHistory, setLoadedHistory] = useState(null);

  /**
   * Load ALL previously-saved conversations for the sidebar.
   */
  const loadAllConversations = useCallback(async () => {
    if (!nonprofitId) return [];
    try {
      const user = await readSessionUser();
      if (!user) return [];

      const { data, error } = await intelligenceApi.listConversations(nonprofitId, user.id, 'phil');

      if (error || !data) return [];

      return data.map((row) => {
        const msgs = row.messages || [];
        const rawTitle = row.session_title || row.title || NEW_CONVERSATION_PLACEHOLDER_TITLE;
        const resolvedTitle = resolveLoadedConversationTitle(String(rawTitle), msgs);
        if (row.id && !isConversationTitlePlaceholder(resolvedTitle)) {
          knownTitlesRef.current.set(row.id, resolvedTitle);
        }
        const { preview, previewLastRole } = getLatestPreviewMeta(msgs);
        const workflowTraceLabels = extractPhilWorkflowTraceLabelsFromMessages(msgs);
        return {
          id: row.id,
          title: resolvedTitle,
          date: row.updated_at,
          preview: preview ? formatPhilConversationPreviewSnippet(preview) : '',
          previewLastRole,
          modeKey: row.mode_key || row.assistant_key || 'phil',
          workflowTraceLabels: workflowTraceLabels.length > 0 ? workflowTraceLabels : null,
          lastJobStatus: row.last_job_status || null,
          branchLabel: row.branch_label || null,
          branchedFromConversationId: row.branched_from_conversation_id || null,
          branchedFromMessageIndex: row.branched_from_message_index ?? null,
          archivedAt: row.archived_at || null,
          pinnedAt: row.pinned_at || null,
          workspaceLabel: row.workspace_label ?? null,
          ownerUserId: row.user_id ?? null,
          sharedWithOrg: Boolean(row.shared_with_org_at),
        };
      });
    } catch (err) {
      console.warn('[Phil] Failed to load conversations list:', err.message);
      return [];
    }
  }, [nonprofitId]);

  /**
   * Warm hydration cache without mutating sidebar “loaded” state (safe on hover).
   */
  const prefetchConversation = useCallback(
    async (conversationId: string | null | undefined) => {
      if (!nonprofitId || !conversationId) return;
      if (getPhilConversationHydrationCache(conversationId)) return;
      try {
        const { messages } = await loadHydratedPhilConversationMessages(conversationId);
        if (messages.length > 0) {
          setPhilConversationHydrationCache(conversationId, messages);
        }
      } catch {
        /* non-fatal */
      }
    },
    [nonprofitId],
  );

  /**
   * Load a specific conversation's history.
   */
  const loadConversation = useCallback(
    async (id) => {
      if (!nonprofitId || !id) return [];
      try {
        const cached = getPhilConversationHydrationCache(id);
        if (cached && cached.length > 0) {
          persistedConvoId.current = id;
          setLoadedHistory(cached);
          return cached;
        }

        const { resolvedId, messages } = await loadHydratedPhilConversationMessages(id);
        if (messages.length < 1) return [];

        const rowId = resolvedId || id;
        persistedConvoId.current = rowId;
        setPhilConversationHydrationCache(rowId, messages);
        setLoadedHistory(messages);
        return messages;
      } catch (err) {
        console.warn('[Phil] Failed to load conversation:', err.message);
        return [];
      }
    },
    [nonprofitId],
  );

  const rawPersistMessages = useCallback(
    async (
      rawMsgs: unknown[],
      activeId: string | null,
      title: string | null,
      options: Record<string, unknown> = {},
    ): Promise<{ error: Error | null }> => {
      if (!nonprofitId || !activeId) return { error: null };
      const msgs = rawMsgs as Array<Record<string, unknown>>;

      try {
        const user = await readSessionUser();
        if (!user) return { error: new Error('Not signed in') };

        const storable = msgs
          .filter((m) => m.role === 'user' || m.role === 'assistant')
          .map((m) => serializePhilMessageForStorage(m));

        if (storable.length < 1) return { error: null };

        const userTurns = storable.filter((message) => message.role === 'user');
        const assistantTurns = storable.filter((message) => message.role === 'assistant');
        const latestTaskStateId =
          options.currentTaskId ||
          [...msgs].reverse().find((message) => message.taskStateId)?.taskStateId ||
          null;

        const providedTitle =
          typeof title === 'string' && !isConversationTitlePlaceholder(title) ? title.trim() : null;
        if (providedTitle) knownTitlesRef.current.set(activeId, providedTitle);
        const firstUserTurn = userTurns[0];
        const derivedTitle = firstUserTurn
          ? summarizeFirstConversationAction({
              userMessage: typeof firstUserTurn.content === 'string' ? firstUserTurn.content : null,
              attachmentName: firstUserTurn.attachment?.name ?? null,
            })
          : null;
        const resolvedTitle =
          providedTitle ??
          knownTitlesRef.current.get(activeId) ??
          derivedTitle ??
          NEW_CONVERSATION_PLACEHOLDER_TITLE;

        // `summary` stays null; server working-memory owns distillation.
        const savePayload: Record<string, unknown> = {
          conversationId: activeId,
          title: resolvedTitle,
          sessionTitle: resolvedTitle,
          workingSummary: {
            lastUserMessage: userTurns[userTurns.length - 1]?.content || null,
            lastAssistantMessage: assistantTurns[assistantTurns.length - 1]?.content || null,
            summary: null,
          },
          currentTaskId: latestTaskStateId,
          modeKey:
            options.modeKey ||
            [...msgs].reverse().find((message) => message.modeKey)?.modeKey ||
            'phil',
          lastJobStatus:
            options.lastJobStatus ||
            [...msgs].reverse().find((message) => message.jobStatus)?.jobStatus ||
            null,
        };

        if (options.workspaceLabel !== undefined) {
          savePayload.workspaceLabel = options.workspaceLabel;
        }

        const { data, error } = await intelligenceApi.saveConversation(
          nonprofitId,
          user.id,
          'phil',
          storable,
          savePayload,
        );

        if (error) {
          console.error('[Phil] Error saving conversation:', error);
          const msg =
            typeof error === 'object' &&
            'message' in error &&
            typeof (error as { message: unknown }).message === 'string'
              ? (error as { message: string }).message
              : 'Failed to save conversation';
          return { error: new Error(msg) };
        }

        if (data?.id) {
          persistedConvoId.current = data.id;
        }
        return { error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Memory persist failed';
        console.warn('[Phil] Memory persist failed (non-blocking):', message);
        return { error: err instanceof Error ? err : new Error(message) };
      }
    },
    [nonprofitId],
  );

  const { persistMessages, saveFailure, retryConversationSave } =
    usePhilConversationSaveGuard(rawPersistMessages);

  /** Reset the tracked DB row ID (e.g., on conversation switch) */
  const resetPersistedId = useCallback(() => {
    persistedConvoId.current = null;
    setLoadedHistory(null);
  }, []);

  const deleteConversation = useCallback(
    async (id) => {
      if (!nonprofitId || !id) return;
      try {
        const user = await readSessionUser();
        if (!user) return;
        await intelligenceApi.deleteConversation(id);
      } catch (err) {
        console.warn('[Phil] Failed to delete conversation:', err.message);
      }
    },
    [nonprofitId],
  );

  /**
   * Delete ALL of the signed-in user's Phil conversations for this nonprofit.
   * Scoped server-side by nonprofit + user + assistant key (never cross-org).
   * Returns the error (if any) so callers can keep local thread state in sync.
   */
  const clearAllConversations = useCallback(async (): Promise<{ error: Error | null }> => {
    if (!nonprofitId) return { error: null };
    try {
      const user = await readSessionUser();
      if (!user) return { error: null };
      const { error } = await intelligenceApi.clearAllConversations(nonprofitId, user.id, 'phil');
      if (error) {
        const message =
          typeof error === 'object' && 'message' in error
            ? String((error as { message: unknown }).message)
            : 'Failed to clear conversations';
        return { error: new Error(message) };
      }
      return { error: null };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to clear conversations';
      console.warn('[Phil] Failed to clear all conversations:', message);
      return { error: err instanceof Error ? err : new Error(message) };
    }
  }, [nonprofitId]);

  const updateConversationTitle = useCallback(
    async (id: string, newTitle: string) => {
      if (!nonprofitId || !id || !newTitle) return;
      if (!isConversationTitlePlaceholder(newTitle)) {
        knownTitlesRef.current.set(id, newTitle.trim());
      }
      try {
        await intelligenceApi.updateConversationTitle(id, newTitle);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to update title';
        console.warn('[Phil] Failed to update title:', message);
      }
    },
    [nonprofitId],
  );

  const updateConversationState = useCallback(
    async (id, payload) => {
      if (!nonprofitId || !id) return { data: null, error: null };
      try {
        return await intelligenceApi.updateConversationState(id, payload);
      } catch (err) {
        console.warn('[Phil] Failed to update conversation state:', err.message);
        return { data: null, error: err };
      }
    },
    [nonprofitId],
  );

  const branchConversation = useCallback(
    async ({ conversationId, messageIndex, branchLabel, modeKey }) => {
      if (!nonprofitId || !conversationId) return { data: null, error: null };
      try {
        return await intelligenceApi.branchConversation({
          conversationId,
          messageIndex,
          branchLabel,
          modeKey,
        });
      } catch (err) {
        console.warn('[Phil] Failed to branch conversation:', err.message);
        return { data: null, error: err };
      }
    },
    [nonprofitId],
  );

  return {
    persistMessages,
    conversationSaveFailure: saveFailure,
    retryConversationSave,
    resetPersistedId,
    prefetchConversation,
    loadAllConversations,
    loadConversation,
    deleteConversation,
    clearAllConversations,
    updateConversationTitle,
    updateConversationState,
    branchConversation,
    loadedHistory,
  };
};
