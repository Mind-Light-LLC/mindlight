import {
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import { closeRealtimeChannel, isRealtimeAvailable, openRealtimeChannel } from '@lib/realtime';
import { decryptMessage } from '@lib/chatCrypto';
import { fetchUnknownProfiles } from './teamChatDataAccess';
import { subscribeChatNotifications } from './teamChatNotificationsBus';

/** Coalesce bursts of realtime traffic into single follow-up requests. */
const PROFILE_FETCH_BATCH_MS = 250;
const MARK_READ_DEBOUNCE_MS = 1500;

type SubscriptionRefs = {
  activeChannelRef: MutableRefObject<string | null>;
  userProfilesRef: MutableRefObject<
    Record<string, { full_name?: string; avatar_url?: string; email?: string }>
  >;
};

type SubscriptionSetters = {
  setMessages: Dispatch<SetStateAction<Array<Record<string, unknown>>>>;
  setUserProfiles: Dispatch<
    SetStateAction<Record<string, { full_name?: string; avatar_url?: string; email?: string }>>
  >;
  setUnreadCounts: Dispatch<SetStateAction<Record<string, number>>>;
  markAsRead: (channelId: string) => Promise<void>;
};

/** Realtime team_messages + chat_notifications subscriptions for General Chat. */
export function useTeamChatSubscriptions(
  nonprofitId: string | undefined,
  userId: string | undefined,
  refs: SubscriptionRefs,
  setters: SubscriptionSetters,
) {
  const subscriptionRef = useRef<ReturnType<typeof openRealtimeChannel>>(null);
  const pendingProfileIdsRef = useRef<Set<string>>(new Set());
  const profileFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const markReadTimerRef = useRef<{
    channelId: string;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const { activeChannelRef, userProfilesRef } = refs;
  const { setMessages, setUserProfiles, setUnreadCounts, markAsRead } = setters;

  useEffect(() => {
    if (!isRealtimeAvailable() || !nonprofitId) return undefined;
    if (subscriptionRef.current) closeRealtimeChannel(subscriptionRef.current);
    const pendingProfileIds = pendingProfileIdsRef.current;

    const mergeDecrypted = async (
      row: Record<string, unknown>,
    ): Promise<Record<string, unknown>> => {
      const decrypted =
        row.content && typeof row.content === 'string'
          ? await decryptMessage(row.content, nonprofitId)
          : row.content;
      return { ...row, content: decrypted };
    };

    // One profiles query per burst of inserts instead of one per message.
    const queueProfileFetch = (senderId: unknown) => {
      if (typeof senderId !== 'string' || !senderId) return;
      if (userProfilesRef.current[senderId]) return;
      pendingProfileIdsRef.current.add(senderId);
      if (profileFlushTimerRef.current) return;
      profileFlushTimerRef.current = setTimeout(async () => {
        profileFlushTimerRef.current = null;
        const ids = Array.from(pendingProfileIdsRef.current);
        pendingProfileIdsRef.current.clear();
        const profiles = await fetchUnknownProfiles(ids, userProfilesRef.current);
        if (Object.keys(profiles).length > 0) {
          setUserProfiles((prev) => ({ ...prev, ...profiles }));
        }
      }, PROFILE_FETCH_BATCH_MS);
    };

    const channel = openRealtimeChannel(`team-chat-${nonprofitId}`);
    if (!channel) return undefined;
    channel
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'team_messages',
          filter: `nonprofit_id=eq.${nonprofitId}`,
        },
        async (payload) => {
          const newMsg = payload.new as Record<string, unknown>;
          if (newMsg.channel_id !== activeChannelRef.current) return;
          const decryptedMsg = await mergeDecrypted(newMsg);
          setMessages((prev) =>
            prev.some((m) => m.id === decryptedMsg.id)
              ? // Echo of an optimistic append — adopt the server row (clears _pending).
                prev.map((m) => (m.id === decryptedMsg.id ? decryptedMsg : m))
              : [...prev, decryptedMsg],
          );
          queueProfileFetch(newMsg.user_id);
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'team_messages',
          filter: `nonprofit_id=eq.${nonprofitId}`,
        },
        async (payload) => {
          const updated = payload.new as Record<string, unknown>;
          if (updated.channel_id !== activeChannelRef.current) return;
          const decryptedMsg = await mergeDecrypted(updated);
          setMessages((prev) =>
            prev.map((m) => (m.id === decryptedMsg.id ? { ...m, ...decryptedMsg } : m)),
          );
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'team_messages',
          filter: `nonprofit_id=eq.${nonprofitId}`,
        },
        (payload) => {
          setMessages((prev) => prev.filter((m) => m.id !== payload.old.id));
        },
      )
      .subscribe();

    subscriptionRef.current = channel;
    return () => {
      if (profileFlushTimerRef.current) {
        clearTimeout(profileFlushTimerRef.current);
        profileFlushTimerRef.current = null;
      }
      pendingProfileIds.clear();
      if (subscriptionRef.current) {
        closeRealtimeChannel(subscriptionRef.current);
        subscriptionRef.current = null;
      }
    };
  }, [nonprofitId, activeChannelRef, userProfilesRef, setMessages, setUserProfiles]);

  useEffect(() => {
    if (!userId) return undefined;

    // Notifications for the channel being viewed: clear them with one debounced
    // write per burst instead of one RPC per incoming message.
    const scheduleMarkAsRead = (channelId: string) => {
      const pending = markReadTimerRef.current;
      if (pending && pending.channelId === channelId) return;
      if (pending) {
        clearTimeout(pending.timer);
        void markAsRead(pending.channelId);
      }
      markReadTimerRef.current = {
        channelId,
        timer: setTimeout(() => {
          markReadTimerRef.current = null;
          void markAsRead(channelId);
        }, MARK_READ_DEBOUNCE_MS),
      };
    };

    const unsubscribe = subscribeChatNotifications(userId, (notif) => {
      const channelId = notif.channel_id;
      if (!channelId) return;
      if (channelId === activeChannelRef.current) {
        scheduleMarkAsRead(channelId);
      } else {
        setUnreadCounts((prev) => ({
          ...prev,
          [channelId]: (prev[channelId] || 0) + 1,
        }));
      }
    });

    return () => {
      unsubscribe();
      if (markReadTimerRef.current) {
        clearTimeout(markReadTimerRef.current.timer);
        // Flush so reads observed while mounted aren't lost on unmount.
        void markAsRead(markReadTimerRef.current.channelId);
        markReadTimerRef.current = null;
      }
    };
  }, [userId, markAsRead, activeChannelRef, setUnreadCounts]);
}
