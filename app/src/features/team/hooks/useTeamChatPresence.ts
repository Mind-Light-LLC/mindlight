import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@lib/supabaseClient'; // eslint-disable-line no-restricted-imports -- reads and upserts team_channel_reads; T507 moves them into src/api
import { closeRealtimeChannel, openRealtimeChannel } from '@lib/realtime';

const TYPING_TTL_MS = 4000;
const TYPING_THROTTLE_MS = 1500;

type TypingPayload = { channelId: string; userId: string; name: string };

type UseTeamChatPresenceArgs = {
  nonprofitId?: string;
  userId?: string;
  userName?: string;
  activeChannelId?: string | null;
};

type ReadPayload = { channelId: string; userId: string; at: string };

/** Who is typing, carried by profile id so the row can show their face. */
export type TeamChatTypist = { userId: string; name: string };

type PresenceState = {
  /** Profile ids currently connected to the team presence channel. */
  onlineUserIds: Set<string>;
  /**
   * Whoever is typing in the active channel, excluding the current user.
   *
   * Carries the profile id, not just the display name: the typing row shows
   * each person's avatar, and the name alone cannot resolve one. Identity also
   * makes the TTL sweep correct — two teammates who share a display name used
   * to evict each other's entry, because expiry matched on the name.
   */
  typists: TeamChatTypist[];
  /** Throttled broadcast that the current user is typing in the active channel. */
  notifyTyping: () => void;
  /** Profile id → last_read_at (ISO) for the active channel. */
  channelReads: Record<string, string>;
  /** Persist + broadcast that the current user has read the active channel now. */
  markRead: () => void;
};

/**
 * One Supabase Realtime channel per nonprofit that carries both live presence
 * (who is online now, for the sidebar dots) and ephemeral typing broadcasts
 * (scoped to the active channel). No database rows — everything here is transient.
 */
function useTeamChatPresence({
  nonprofitId,
  userId,
  userName,
  activeChannelId,
}: UseTeamChatPresenceArgs): PresenceState {
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [typists, setTypists] = useState<TeamChatTypist[]>([]);
  const [channelReads, setChannelReads] = useState<Record<string, string>>({});

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const activeChannelRef = useRef(activeChannelId);
  const userNameRef = useRef(userName);
  const lastTypingSentRef = useRef(0);
  const typingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    activeChannelRef.current = activeChannelId;
  }, [activeChannelId]);
  useEffect(() => {
    userNameRef.current = userName;
  }, [userName]);

  // Typing + read receipts are per-channel; reset them when the channel changes,
  // then seed read receipts from the durable table for the new channel.
  useEffect(() => {
    typingTimersRef.current.forEach((t) => clearTimeout(t));
    typingTimersRef.current.clear();
    setTypists([]);
    setChannelReads({});

    if (!supabase || !activeChannelId) return undefined;
    let cancelled = false;
    void supabase
      .from('team_channel_reads')
      .select('user_id, last_read_at')
      .eq('channel_id', activeChannelId)
      .then(({ data }) => {
        if (cancelled || !data) return;
        setChannelReads(
          Object.fromEntries(data.map((r) => [r.user_id as string, r.last_read_at as string])),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [activeChannelId]);

  useEffect(() => {
    if (!supabase || !nonprofitId || !userId) return undefined;
    const timers = typingTimersRef.current;

    const channel = openRealtimeChannel(`team-presence:${nonprofitId}`, {
      config: { presence: { key: userId } },
    });
    if (!channel) return undefined;

    channel
      .on('presence', { event: 'sync' }, () => {
        setOnlineUserIds(new Set(Object.keys(channel.presenceState())));
      })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const p = payload as TypingPayload;
        if (!p?.userId || p.userId === userId || p.channelId !== activeChannelRef.current) return;
        const existing = timers.get(p.userId);
        if (existing) clearTimeout(existing);
        setTypists((prev) =>
          prev.some((t) => t.userId === p.userId)
            ? prev
            : [...prev, { userId: p.userId, name: p.name }],
        );
        timers.set(
          p.userId,
          setTimeout(() => {
            timers.delete(p.userId);
            setTypists((prev) => prev.filter((t) => t.userId !== p.userId));
          }, TYPING_TTL_MS),
        );
      })
      .on('broadcast', { event: 'read' }, ({ payload }) => {
        const p = payload as ReadPayload;
        if (!p?.userId || p.channelId !== activeChannelRef.current) return;
        setChannelReads((prev) => ({ ...prev, [p.userId]: p.at }));
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void channel.track({ userId, online_at: new Date().toISOString() });
        }
      });

    channelRef.current = channel;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
      closeRealtimeChannel(channel);
      channelRef.current = null;
    };
  }, [nonprofitId, userId]);

  const notifyTyping = useCallback(() => {
    const channel = channelRef.current;
    const channelId = activeChannelRef.current;
    if (!channel || !channelId || !userId) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current < TYPING_THROTTLE_MS) return;
    lastTypingSentRef.current = now;
    const payload: TypingPayload = { channelId, userId, name: userNameRef.current || 'Someone' };
    void channel.send({ type: 'broadcast', event: 'typing', payload });
  }, [userId]);

  const markRead = useCallback(() => {
    const channelId = activeChannelRef.current;
    if (!supabase || !channelId || !userId) return;
    const at = new Date().toISOString();
    setChannelReads((prev) => (prev[userId] === at ? prev : { ...prev, [userId]: at }));
    void supabase
      .from('team_channel_reads')
      .upsert(
        { channel_id: channelId, user_id: userId, last_read_at: at },
        {
          onConflict: 'channel_id,user_id',
        },
      )
      .then(() => {
        const channel = channelRef.current;
        if (channel) {
          const payload: ReadPayload = { channelId, userId, at };
          void channel.send({ type: 'broadcast', event: 'read', payload });
        }
      });
  }, [userId]);

  return { onlineUserIds, typists, notifyTyping, channelReads, markRead };
}

export default useTeamChatPresence;
