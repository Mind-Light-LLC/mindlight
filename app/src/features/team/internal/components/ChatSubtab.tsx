import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import useTeamChat from '../../hooks/useTeamChat';
import useTeamChatFilter from '../../hooks/useTeamChatFilter';
import useTeamChatPresence from '../../hooks/useTeamChatPresence';
import { useTeamChatSkillRunner } from '../../hooks/useTeamChatSkillRunner';
import type { TeamChatPlainMessage } from '../../hooks/useTeamChatPhilReply';
import { useAuth } from '@contexts/AuthContext';
import { glass } from '@styles/tokens';
import { resolveProfileAvatarSrc } from '@lib/profileAvatar';
import { formatChannelLabel } from '../../utils/formatChannelLabel';
import { resolveTypingParticipants } from '../../utils/resolveTypingParticipants';
import ChannelSidebar from './chat/ChannelSidebar';
import GeneralChatHeader from './chat/GeneralChatHeader';
import TeamMembersPanel from './chat/TeamMembersPanel';
import MessageList from './chat/MessageList';
import ComposeBar from './chat/ComposeBar';
import TypingIndicator from './chat/TypingIndicator';

type MemberProfile = { full_name?: string; avatar_url?: string; email?: string };
type TeamMember = { id: string; profile_id: string; profiles?: MemberProfile; status?: string };
type FileMetadata = { name: string; url: string; type: string; size: number; source: string };
const SEEN_RECEIPT_DEBOUNCE_MS = 1500;

const FLEX_COL: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
};
const FULL_SHELL: React.CSSProperties = {
  ...FLEX_COL,
  flex: 1,
  width: '100%',
  height: '100%',
  minHeight: 0,
  position: 'relative',
};
const CLOSE_BTN_STYLE: React.CSSProperties = {
  position: 'absolute',
  inset: '0.85rem 1rem auto auto',
  background: 'rgba(0,0,0,0.04)',
  border: 'none',
  borderRadius: '12px',
  padding: '0.5rem 1rem',
  cursor: 'pointer',
  color: 'var(--ml-color-text-muted, #666)',
  fontSize: '0.75rem',
  fontWeight: '700',
  zIndex: 5,
};

function buildShellStyle(
  baseSurface: boolean,
  fillWorkspace: boolean,
  isExpanded: boolean,
): React.CSSProperties {
  if (baseSurface) {
    return {
      ...FULL_SHELL,
      background: 'var(--ml-color-bg-app, transparent)',
      borderRadius: 0,
      border: 'none',
      boxShadow: 'none',
    };
  }
  if (fillWorkspace) {
    return {
      ...FULL_SHELL,
      background: glass.chrome.bg,
      borderRadius: '16px',
      border: glass.chrome.border,
      boxShadow: `${glass.chrome.innerHighlight}, ${glass.chrome.shadow}`,
      backdropFilter: glass.chrome.blur,
      WebkitBackdropFilter: glass.chrome.blur,
    };
  }
  return {
    ...FLEX_COL,
    height: isExpanded ? '100%' : '600px',
    background: 'var(--ml-color-surface-card, #fff)',
    borderRadius: isExpanded ? '0' : '16px',
    border: isExpanded ? 'none' : '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
  };
}

const getDmInfo = (
  channel: { is_dm?: boolean; dm_members?: string[] } | null,
  team: TeamMember[],
  userId?: string,
) => {
  if (!channel?.is_dm || !channel.dm_members) return null;
  const memberId = channel.dm_members.find((id) => id !== userId);
  const member = team?.find((m) => m.profile_id === memberId);
  return {
    name: member?.profiles?.full_name || 'Team Member',
    avatar: member?.profiles?.avatar_url || null,
    memberId,
    status: member?.status || 'offline',
  };
};

interface ChatSubtabProps {
  team: TeamMember[];
  nonprofit: { id?: string };
  onUnreadChange?: (count: number) => void;
  fillWorkspace?: boolean;
  baseSurface?: boolean;
  isExpanded?: boolean;
  onClose?: () => void;
}

const resolveSelfName = (team: TeamMember[], userId?: string, email?: string | null): string =>
  team?.find((m) => m.profile_id === userId)?.profiles?.full_name || email || 'Someone';

function resolveSeenReaders(
  team: TeamMember[],
  userId: string | undefined,
  channelReads: Record<string, string>,
  lastMessageAt: number | null,
) {
  if (lastMessageAt === null) return [];
  return (team || [])
    .filter((m) => {
      const readAt = m.profile_id !== userId ? channelReads[m.profile_id] : undefined;
      return !!readAt && new Date(readAt).getTime() >= lastMessageAt;
    })
    .map(({ profiles: p }) => ({
      name: p?.full_name || 'Teammate',
      avatarSrc: resolveProfileAvatarSrc({
        avatarUrl: p?.avatar_url ?? null,
        fullName: p?.full_name ?? null,
        email: p?.email ?? null,
      }),
    }));
}

const ChatSubtab = (props: ChatSubtabProps) => {
  const { team, nonprofit, onUnreadChange, fillWorkspace = true, baseSurface = false } = props;
  const { isExpanded = false, onClose } = props;
  const { user } = useAuth();
  const nonprofitId = nonprofit?.id;
  const userId = user?.id;
  const chat = useTeamChat(nonprofitId, userId);
  const { messages, activeChannelId, activeChannel, loading, sending } = chat;
  const { philReplying, unreadCounts, totalUnread, userProfiles } = chat;

  const selfName = resolveSelfName(team, userId, user?.email);
  const presence = useTeamChatPresence({
    nonprofitId,
    userId,
    userName: selfName,
    activeChannelId,
  });
  const { onlineUserIds, typists, notifyTyping, channelReads, markRead } = presence;
  const typingParticipants = resolveTypingParticipants({
    typists,
    philReplying,
    team,
    userProfiles,
  });
  const { filter, setFilter, filteredMessages, filteredEmptyHint } = useTeamChatFilter(messages);
  const { runSkill } = useTeamChatSkillRunner({
    channelId: activeChannelId,
    nonprofitId,
    userId,
    actorName: selfName,
    messages: messages as TeamChatPlainMessage[],
    userProfiles,
  });

  const [messageText, setMessageText] = useState('');
  const [showNewChannel, setShowNewChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [channelSearchQuery, setChannelSearchQuery] = useState('');
  const [showMembersPanel, setShowMembersPanel] = useState(false);

  useEffect(() => {
    onUnreadChange?.(totalUnread);
  }, [totalUnread, onUnreadChange]);

  const markReadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const markReadChannelRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeChannelId || messages.length === 0) return;
    if (markReadChannelRef.current !== activeChannelId) {
      if (markReadTimerRef.current) clearTimeout(markReadTimerRef.current);
      markReadTimerRef.current = null;
      markReadChannelRef.current = activeChannelId;
      markRead();
      return;
    }
    if (markReadTimerRef.current) return;
    markReadTimerRef.current = setTimeout(() => {
      markReadTimerRef.current = null;
      markRead();
    }, SEEN_RECEIPT_DEBOUNCE_MS);
  }, [activeChannelId, messages.length, markRead]);
  useEffect(
    () => () => {
      if (markReadTimerRef.current) clearTimeout(markReadTimerRef.current);
    },
    [],
  );

  const last = messages[messages.length - 1] as { created_at?: string } | undefined;
  const lastMessageAt = last?.created_at ? new Date(last.created_at).getTime() : null;
  const seenReaders = resolveSeenReaders(team, userId, channelReads, lastMessageAt);
  const mentionMembers = (team || [])
    .filter((m) => m.profiles?.full_name && m.profile_id !== userId)
    .map((m) => ({
      profileId: m.profile_id,
      name: m.profiles!.full_name as string,
      avatarUrl: m.profiles?.avatar_url ?? null,
    }));

  const handleSend = async (
    text: string,
    fileMetadata: FileMetadata | null = null,
    mentions: string[] = [],
  ) => {
    if ((!text.trim() && !fileMetadata) || sending) return;
    setMessageText('');
    await chat.sendMessage(text, fileMetadata, mentions);
  };

  const handleCreateChannel = async () => {
    if (!newChannelName.trim()) return;
    await chat.createChannel(newChannelName);
    setNewChannelName('');
    setShowNewChannel(false);
  };

  const dmInfo = getDmInfo(activeChannel, team, userId);
  const isDm = !!activeChannel?.is_dm;
  const activeUnread = activeChannelId ? unreadCounts[activeChannelId] || 0 : 0;
  const activeChannelName =
    typeof activeChannel?.name === 'string' ? activeChannel.name : undefined;
  const channelLabel = formatChannelLabel(isDm ? dmInfo?.name : activeChannelName, isDm);
  const shellStyle = buildShellStyle(baseSurface, fillWorkspace, isExpanded);

  if (loading) {
    return (
      <div style={{ ...shellStyle, alignItems: 'center', justifyContent: 'center' }}>
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
        >
          <Loader2 size={24} color="var(--team-accent, #6366f1)" />
        </motion.div>
        <span
          style={{
            marginLeft: '0.75rem',
            fontSize: '0.9rem',
            color: 'var(--ml-color-text-muted, #999)',
          }}
        >
          Loading chat...
        </span>
      </div>
    );
  }

  const colBg = baseSurface ? 'transparent' : 'var(--ml-color-surface-card, #fff)';

  return (
    <div style={shellStyle}>
      <GeneralChatHeader
        title={isDm ? dmInfo?.name || 'Direct Message' : activeChannelName || 'general'}
        isDm={isDm}
        memberCount={team?.length || 0}
        unreadCount={activeUnread}
        dmStatus={dmInfo?.status}
        showMembersToggle={fillWorkspace && !isDm}
        onToggleMembers={() => setShowMembersPanel(true)}
        filter={filter}
        onFilterChange={setFilter}
        baseSurface={baseSurface}
      />
      <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden', paddingTop: 0 }}>
        <ChannelSidebar
          channels={chat.channels}
          activeChannelId={activeChannelId}
          unreadCounts={unreadCounts}
          team={team}
          userId={userId}
          channelSearchQuery={channelSearchQuery}
          setChannelSearchQuery={setChannelSearchQuery}
          showNewChannel={showNewChannel}
          setShowNewChannel={setShowNewChannel}
          newChannelName={newChannelName}
          setNewChannelName={setNewChannelName}
          onCreateChannel={handleCreateChannel}
          onSelectChannel={chat.selectChannel}
          onDeleteChannel={chat.deleteChannel}
          onOpenDM={chat.openDirectMessage}
          onlineUserIds={onlineUserIds}
        />
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            background: colBg,
          }}
        >
          <MessageList
            messages={filteredMessages}
            emptyHint={filteredEmptyHint}
            userProfiles={userProfiles}
            userId={userId}
            channelId={activeChannelId}
            channelName={channelLabel}
            isDm={isDm}
            seenReaders={seenReaders}
            hasMoreOlder={chat.hasMoreOlder}
            loadingOlder={chat.loadingOlder}
            onLoadOlder={chat.loadOlderMessages}
            onEditMessage={chat.editMessage}
            onDeleteMessage={chat.deleteMessage}
            onToggleReaction={chat.toggleReaction}
          />
          <TypingIndicator typists={typingParticipants} />
          <ComposeBar
            messageText={messageText}
            setMessageText={setMessageText}
            onSend={handleSend}
            sending={sending}
            channelName={channelLabel}
            isDm={isDm}
            nonprofit={nonprofit}
            onTyping={notifyTyping}
            teamMembers={mentionMembers}
            onRunSkill={runSkill}
          />
        </div>
      </div>
      <AnimatePresence>
        {showMembersPanel && (
          <TeamMembersPanel
            team={team}
            userId={userId}
            onOpenDM={chat.openDirectMessage}
            onClose={() => setShowMembersPanel(false)}
          />
        )}
      </AnimatePresence>
      {isExpanded && onClose && (
        <button type="button" onClick={onClose} style={CLOSE_BTN_STYLE}>
          Close
        </button>
      )}
    </div>
  );
};

export default ChatSubtab;
