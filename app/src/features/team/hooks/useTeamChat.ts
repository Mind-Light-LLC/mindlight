import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@lib/supabaseClient'; // eslint-disable-line no-restricted-imports -- sends messages, creates and deletes channels, calls two chat RPCs; T507 moves these into src/api
import { encryptMessage } from '@lib/chatCrypto';
import { fetchUnreadCounts } from './teamChatNotifications';
import { fetchTeamChannels, fetchTeamMessages, fetchUnknownProfiles } from './teamChatDataAccess';
import {
  deleteTeamMessageWithNotice,
  editTeamMessage,
  toggleMessageReaction,
} from './teamChatMessageOps';
import { dispatchPhilTeamChatReply } from './useTeamChatPhilReply';
import { useTeamChatSubscriptions } from './useTeamChatSubscriptions';
import { mentionsPhil } from '../utils/parseAgentMentions';

/**
 * Ceiling on the "Phil is typing" row, in ms. A grounded turn runs well under
 * this; the bound exists so a dropped promise cannot leave the dots animating
 * indefinitely. Slightly above the loop's own ~45s turn wall.
 */
const PHIL_REPLY_MAX_MS = 60_000;

const useTeamChat = (nonprofitId: string | undefined, userId: string | undefined) => {
  const [channels, setChannels] = useState<Array<Record<string, unknown>>>([]);
  const [messages, setMessages] = useState<Array<Record<string, unknown>>>([]);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  /**
   * True while Phil is composing a reply to an @mention, so the composer can show
   * the same animated typing row teammates get. Without it a user @mentions Phil
   * and sees nothing at all until the reply row arrives over realtime, which on a
   * grounded turn is ten seconds or more of silence.
   */
  const [philReplying, setPhilReplying] = useState(false);
  /**
   * Hard stop on the indicator. `dispatchPhilTeamChatReply` is fired and
   * forgotten, so a hung or failed call would otherwise leave "Phil is typing"
   * spinning forever, which is a worse lie than showing nothing.
   */
  const philReplyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const loadingOlderRef = useRef(false);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [userProfiles, setUserProfiles] = useState<
    Record<string, { full_name?: string; avatar_url?: string; email?: string }>
  >({});
  const [totalUnread, setTotalUnread] = useState(0);

  const activeChannelRef = useRef(activeChannelId);
  const messagesRef = useRef(messages);
  const userProfilesRef = useRef(userProfiles);

  useEffect(() => {
    activeChannelRef.current = activeChannelId;
  }, [activeChannelId]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    userProfilesRef.current = userProfiles;
  }, [userProfiles]);

  useEffect(() => {
    setTotalUnread(Object.values(unreadCounts).reduce((sum, c) => sum + c, 0));
  }, [unreadCounts]);

  const markAsRead = useCallback(
    async (channelId: string) => {
      setUnreadCounts((prev) => ({ ...prev, [channelId]: 0 }));
      if (!supabase || !userId || !channelId) return;
      try {
        await supabase.rpc('mark_channel_notifications_read', {
          p_channel_id: channelId,
          p_user_id: userId,
        });
      } catch (err) {
        console.warn('mark_channel_notifications_read RPC:', (err as Error).message);
      }
    },
    [userId],
  );

  const loadChannels = useCallback(async () => {
    if (!nonprofitId || !userId) return;
    const data = await fetchTeamChannels(nonprofitId, userId);
    setChannels(data);
    if (data.length > 0) {
      const savedChannel = localStorage.getItem(`mindlight_chat_channel_${nonprofitId}`);
      const defaultChannel = data.find((c) => c.name === 'general') || data[0];
      const target = data.find((c) => c.id === savedChannel) || defaultChannel;
      setActiveChannelId(target.id as string);
    }
    setLoading(false);
  }, [nonprofitId, userId]);

  const loadMessages = useCallback(async () => {
    if (!activeChannelId || !nonprofitId) return;
    const { messages: data, hasMore } = await fetchTeamMessages(activeChannelId, nonprofitId);
    setMessages(data);
    setHasMoreOlder(hasMore);
    const senderIds = Array.from<string>(
      new Set<string>(
        data.flatMap((m) => {
          const row = m as Record<string, unknown>;
          return typeof row.user_id === 'string' ? [row.user_id] : [];
        }),
      ),
    );
    const newProfiles = await fetchUnknownProfiles(senderIds, userProfilesRef.current);
    if (Object.keys(newProfiles).length > 0) {
      setUserProfiles((prev) => ({ ...prev, ...newProfiles }));
    }
    // The one notification-clearing write per channel focus; while the channel
    // stays open, the realtime layer coalesces further clears.
    markAsRead(activeChannelId);
  }, [activeChannelId, markAsRead, nonprofitId]);

  const loadOlderMessages = useCallback(async () => {
    if (!activeChannelId || !nonprofitId || loadingOlderRef.current) return;
    const oldest = messagesRef.current[0] as { created_at?: string } | undefined;
    if (!oldest?.created_at) return;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const { messages: older, hasMore } = await fetchTeamMessages(activeChannelId, nonprofitId, {
        before: oldest.created_at,
      });
      // Drop the page if the user switched channels while it was in flight.
      if (activeChannelRef.current !== activeChannelId) return;
      setHasMoreOlder(hasMore);
      if (older.length > 0) {
        setMessages((prev) => {
          const known = new Set(prev.map((m) => m.id));
          const fresh = older.filter((m) => !known.has(m.id));
          return fresh.length > 0 ? [...fresh, ...prev] : prev;
        });
      }
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [activeChannelId, nonprofitId]);

  const sendMessage = useCallback(
    async (
      content: string,
      fileMetadata: Record<string, unknown> | null = null,
      mentions: string[] = [],
    ) => {
      if (
        !supabase ||
        !activeChannelId ||
        !userId ||
        !nonprofitId ||
        (!content.trim() && !fileMetadata)
      ) {
        return;
      }
      setSending(true);
      try {
        const encryptedContent = content.trim()
          ? await encryptMessage(content.trim(), nonprofitId)
          : null;

        // content and message_meta are NOT NULL in the DB; never insert explicit nulls.
        const { data: inserted, error } = await supabase
          .from('team_messages')
          .insert({
            channel_id: activeChannelId,
            nonprofit_id: nonprofitId,
            user_id: userId,
            content: encryptedContent ?? '',
            file_metadata: fileMetadata,
            is_system: false,
            message_meta: mentions.length > 0 ? { mentions } : {},
          })
          .select('*')
          .single();

        if (error) {
          console.error('Failed to send message:', error);
          return;
        }

        if (inserted?.id) {
          // Show the send immediately; the realtime echo swaps in the server
          // row and clears the pending flag (deduped by id on both sides).
          const localRow: Record<string, unknown> = {
            ...inserted,
            content: content.trim(),
            _pending: true,
          };
          setMessages((prev) =>
            prev.some((m) => m.id === localRow.id) ? prev : [...prev, localRow],
          );
        }

        if (inserted?.id && mentionsPhil(content)) {
          setPhilReplying(true);
          if (philReplyTimerRef.current) clearTimeout(philReplyTimerRef.current);
          philReplyTimerRef.current = setTimeout(() => setPhilReplying(false), PHIL_REPLY_MAX_MS);
          void dispatchPhilTeamChatReply({
            prompt: content,
            messageId: inserted.id,
            channelId: activeChannelId,
            nonprofitId,
            userId,
            messages: [
              ...(messagesRef.current as Array<{
                id: string;
                user_id: string;
                content?: string | null;
              }>),
              { id: inserted.id, user_id: userId, content: content.trim() },
            ],
            userProfiles: userProfilesRef.current,
          })
            .catch((err) => console.error('Phil team chat reply failed:', err))
            .finally(() => {
              // Settled either way. The realtime row may still be in flight, but
              // the honest signal is "Phil stopped composing", and leaving the
              // dots up past that reads as a hang.
              if (philReplyTimerRef.current) clearTimeout(philReplyTimerRef.current);
              setPhilReplying(false);
            });
        }
      } catch (err) {
        console.error('Failed to send message:', err);
      } finally {
        setSending(false);
      }
    },
    [activeChannelId, userId, nonprofitId],
  );

  const editMessage = useCallback(
    async (messageId: string, newContent: string) => {
      if (!newContent.trim() || !nonprofitId) return;
      const existing = messagesRef.current.find((m) => m.id === messageId);
      const { error } = await editTeamMessage(
        messageId,
        existing?.message_meta,
        newContent,
        nonprofitId,
      );
      if (error) console.error('Failed to edit message:', error);
    },
    [nonprofitId],
  );

  const deleteMessage = useCallback(
    async (messageId: string, actorName: string) => {
      if (!activeChannelId || !nonprofitId || !userId) return;
      const { error } = await deleteTeamMessageWithNotice(
        messageId,
        activeChannelId,
        nonprofitId,
        userId,
        actorName,
      );
      if (error) console.error('Failed to delete message:', error);
    },
    [activeChannelId, nonprofitId, userId],
  );

  const toggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!userId) return;
      const existing = messagesRef.current.find((m) => m.id === messageId);
      if (!existing) return;
      const { error } = await toggleMessageReaction(
        { id: messageId, message_meta: existing.message_meta },
        emoji,
        userId,
      );
      if (error) console.error('Failed to toggle reaction:', error);
    },
    [userId],
  );

  const createChannel = useCallback(
    async (name: string, description = '') => {
      if (!supabase || !nonprofitId || !userId) return null;
      const slug = name
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '');
      const { data, error } = await supabase
        .from('team_channels')
        .insert({
          nonprofit_id: nonprofitId,
          name: slug,
          description: description || `Channel for ${name}`,
          created_by: userId,
          is_default: false,
        })
        .select()
        .single();
      if (error) {
        console.error('Failed to create channel:', error);
        return null;
      }
      await supabase.from('team_messages').insert({
        channel_id: data.id,
        nonprofit_id: nonprofitId,
        user_id: userId,
        content: `📢 ${
          slug === 'general'
            ? 'Team Chat'
            : slug
                .split('-')
                .map((p: string) => p.charAt(0).toUpperCase() + p.slice(1))
                .join(' ')
        } created. Invite your team to start collaborating!`,
        is_system: true,
      });
      setChannels((prev) => [...prev, data]);
      setActiveChannelId(data.id);
      return data;
    },
    [nonprofitId, userId],
  );

  const deleteChannel = useCallback(async (channelId: string) => {
    if (!supabase) return;
    await supabase.from('team_channels').delete().eq('id', channelId);
    setChannels((prev) => {
      const remaining = prev.filter((c) => c.id !== channelId);
      if (activeChannelRef.current === channelId) {
        const general = remaining.find((c) => c.name === 'general');
        setActiveChannelId((general?.id as string) || (remaining[0]?.id as string) || null);
      }
      return remaining;
    });
  }, []);

  const openDirectMessage = useCallback(
    async (targetUserId: string) => {
      if (!supabase || !nonprofitId || !userId || targetUserId === userId) return null;
      try {
        const { data: channelId, error } = await supabase.rpc('get_or_create_dm_channel', {
          p_nonprofit_id: nonprofitId,
          p_user_a: userId,
          p_user_b: targetUserId,
        });
        if (error) {
          console.error('Failed to create DM channel:', error);
          return null;
        }
        const allChannels = await fetchTeamChannels(nonprofitId, userId);
        setChannels(allChannels);
        setActiveChannelId(channelId);
        localStorage.setItem(`mindlight_chat_channel_${nonprofitId}`, channelId);
        return channelId;
      } catch (err) {
        console.error('DM creation error:', err);
        return null;
      }
    },
    [nonprofitId, userId],
  );

  const selectChannel = useCallback(
    (channelId: string) => {
      setActiveChannelId(channelId);
      if (nonprofitId) localStorage.setItem(`mindlight_chat_channel_${nonprofitId}`, channelId);
    },
    [nonprofitId],
  );

  useEffect(() => {
    void loadChannels();
  }, [loadChannels]);

  useEffect(() => {
    void loadMessages();
  }, [activeChannelId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (nonprofitId && userId) fetchUnreadCounts(userId, nonprofitId).then(setUnreadCounts);
  }, [channels, userId, nonprofitId]);

  useTeamChatSubscriptions(
    nonprofitId,
    userId,
    { activeChannelRef, userProfilesRef },
    {
      setMessages,
      setUserProfiles,
      setUnreadCounts,
      markAsRead,
    },
  );

  return {
    channels,
    messages,
    activeChannelId,
    activeChannel: channels.find((c) => c.id === activeChannelId) || null,
    loading,
    sending,
    philReplying,
    hasMoreOlder,
    loadingOlder,
    unreadCounts,
    totalUnread,
    userProfiles,
    selectChannel,
    loadOlderMessages,
    sendMessage,
    editMessage,
    deleteMessage,
    toggleReaction,
    createChannel,
    deleteChannel,
    openDirectMessage,
    markAsRead,
    refresh: loadChannels,
  };
};

export default useTeamChat;
