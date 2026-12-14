import type { RealtimeChannel } from '@supabase/supabase-js';
import { closeRealtimeChannel, isRealtimeAvailable, openRealtimeChannel } from '@lib/realtime';

export type ChatNotificationRow = { channel_id?: string };
type ChatNotificationListener = (notif: ChatNotificationRow) => void;

type BusEntry = {
  channel: RealtimeChannel;
  listeners: Set<ChatNotificationListener>;
};

const entries = new Map<string, BusEntry>();

/**
 * One shared Realtime subscription to chat_notifications per user. The nav
 * badge hook and the open-chat hook both consume it, so the app never holds
 * two identical postgres_changes channels at once.
 */
export function subscribeChatNotifications(
  userId: string,
  listener: ChatNotificationListener,
): () => void {
  if (!isRealtimeAvailable() || !userId) return () => {};

  let entry = entries.get(userId);
  if (!entry) {
    const channel = openRealtimeChannel(`chat-notifs-shared-${userId}`);
    if (!channel) return () => {};
    channel
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as ChatNotificationRow;
          entries.get(userId)?.listeners.forEach((notify) => notify(row));
        },
      )
      .subscribe();
    entry = { channel, listeners: new Set() };
    entries.set(userId, entry);
  }

  entry.listeners.add(listener);
  return () => {
    const current = entries.get(userId);
    if (!current) return;
    current.listeners.delete(listener);
    if (current.listeners.size === 0) {
      entries.delete(userId);
      closeRealtimeChannel(current.channel);
    }
  };
}
