import api from '../../../api/client';
import { intelligenceApi } from '../../../api';
import { hydratePhilMessageFromStorage } from '../utils/philMessageSerialization';

/**
 * Loads and hydrates persisted messages for a thread (Phil workspace).
 */
export async function loadHydratedPhilConversationMessages(conversationId: string): Promise<{
  resolvedId: string;
  messages: unknown[];
}> {
  if (!conversationId?.trim()) {
    return { resolvedId: '', messages: [] };
  }
  const auth = api.supabase?.auth;
  const user =
    typeof auth?.getSession === 'function'
      ? await auth
          .getSession()
          .then(({ data, error }) => (error ? null : (data?.session?.user ?? null)))
      : typeof auth?.getUser === 'function'
        ? await auth.getUser().then(({ data, error }) => (error ? null : (data?.user ?? null)))
        : null;
  if (!user) return { resolvedId: '', messages: [] };

  const { data, error } = await intelligenceApi.getConversationById(conversationId);
  if (error || !data) return { resolvedId: '', messages: [] };

  const msgs = data.messages || [];
  if (!Array.isArray(msgs) || msgs.length < 1) {
    return { resolvedId: data.id ?? conversationId, messages: [] };
  }
  const restored = msgs.map((m) => hydratePhilMessageFromStorage(m as Record<string, unknown>));
  return { resolvedId: data.id ?? conversationId, messages: restored };
}
