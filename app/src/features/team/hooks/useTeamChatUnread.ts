import { useState, useEffect } from 'react';
import { fetchUnreadCounts, sumUnreadCounts } from './teamChatNotifications';
import { subscribeChatNotifications } from './teamChatNotificationsBus';

/**
 * Lightweight unread-only subscription for Team nav badges.
 * Full chat state lives in useTeamChat when General Chat is open; both hooks
 * share one realtime channel through the notifications bus.
 */
const useTeamChatUnread = (nonprofitId: string | undefined, userId: string | undefined) => {
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [totalUnread, setTotalUnread] = useState(0);

  useEffect(() => {
    setTotalUnread(sumUnreadCounts(unreadCounts));
  }, [unreadCounts]);

  useEffect(() => {
    if (!nonprofitId || !userId) {
      setUnreadCounts({});
      return;
    }
    fetchUnreadCounts(userId, nonprofitId).then(setUnreadCounts);
  }, [nonprofitId, userId]);

  useEffect(() => {
    if (!userId) return undefined;
    return subscribeChatNotifications(userId, (notif) => {
      if (!notif.channel_id) return;
      setUnreadCounts((prev) => ({
        ...prev,
        [notif.channel_id!]: (prev[notif.channel_id!] || 0) + 1,
      }));
    });
  }, [userId]);

  return { unreadCounts, totalUnread };
};

export default useTeamChatUnread;
