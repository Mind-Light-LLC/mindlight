import api from '@api/client';

/** Get per-channel unread counts from the chat_notifications table. */
export async function fetchUnreadCounts(
  userId: string,
  nonprofitId: string,
): Promise<Record<string, number>> {
  if (!api.supabase || !userId || !nonprofitId) return {};

  const { data, error } = await api.supabase
    .from('chat_notifications')
    .select('channel_id')
    .eq('user_id', userId)
    .eq('nonprofit_id', nonprofitId)
    .eq('is_read', false);

  if (error) {
    console.error('Failed to load unread counts:', error);
    return {};
  }

  const counts: Record<string, number> = {};
  (data || []).forEach((n) => {
    counts[n.channel_id] = (counts[n.channel_id] || 0) + 1;
  });
  return counts;
}

/** Sum all channel unread counts into a single badge number. */
export function sumUnreadCounts(counts: Record<string, number>): number {
  return Object.values(counts).reduce((sum, c) => sum + c, 0);
}
