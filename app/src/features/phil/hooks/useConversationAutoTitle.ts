import { useCallback } from 'react';
import { intelligenceApi } from '../../../api';
import { usePhilConversations } from '@contexts/PhilConversationsContext';
import { isConversationTitlePlaceholder } from '../constants/conversationTitles';
import { resolveConversationTitle } from '../utils/generateConversationTitle';

/**
 * Auto-titles a brand-new Phil thread after its first assistant turn.
 *
 * Returns a stable `applyAutoTitle(conversationId, firstMessage, ...)` you can
 * fire-and-forget from the send path. It:
 *   1. asks Edge for a short title using the user ask + assistant reply,
 *      falling back to the deterministic title on any failure;
 *   2. persists + updates list state via the context `renameConversation`;
 *   3. flags the row as freshly titled ONLY when the title came from the model,
 *      so the Recents typewriter plays once for AI titles.
 */
export function useConversationAutoTitle() {
  const { conversations, renameConversation, markConversationFreshlyTitled } =
    usePhilConversations();

  const applyAutoTitle = useCallback(
    async (
      conversationId: string,
      firstMessage: string,
      nonprofitId: string | null | undefined,
      assistantMessage?: string | null,
    ) => {
      if (!conversationId || !String(firstMessage ?? '').trim()) return;

      const { title, fromModel } = await resolveConversationTitle(
        firstMessage,
        nonprofitId,
        intelligenceApi.generateConversationTitle,
        assistantMessage,
      );

      const existing = Array.isArray(conversations)
        ? (conversations.find((c: { id?: string }) => c?.id === conversationId) as
            { title?: string } | undefined)
        : undefined;
      if (fromModel || !existing || isConversationTitlePlaceholder(existing.title)) {
        renameConversation(conversationId, title);
      }
      if (fromModel) {
        markConversationFreshlyTitled(conversationId);
      }
    },
    [conversations, renameConversation, markConversationFreshlyTitled],
  );

  return { applyAutoTitle };
}
