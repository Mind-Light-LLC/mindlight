import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, Lock } from 'lucide-react';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import { resolveProfileAvatarSrc } from '@lib/profileAvatar';

import { getDmDisplayName } from './channel-sidebar/helpers';
import ChannelListItem from './channel-sidebar/ChannelListItem';
import DmChannelItem from './channel-sidebar/DmChannelItem';
import TeamMemberItem from './channel-sidebar/TeamMemberItem';

// ═══════════════════════════════════════════════════════════════════════════════
// ChannelSidebar — left panel with channel list + DM list
// ═══════════════════════════════════════════════════════════════════════════════
const ChannelSidebar = ({
  channels,
  activeChannelId,
  unreadCounts,
  team,
  userId,
  channelSearchQuery,
  setChannelSearchQuery,
  showNewChannel,
  setShowNewChannel,
  newChannelName,
  setNewChannelName,
  onCreateChannel,
  onSelectChannel,
  onDeleteChannel,
  onOpenDM,
  onlineUserIds,
}) => {
  const confirm = useConfirmDialog();
  const isOnline = (profileId) => Boolean(onlineUserIds?.has?.(profileId));

  // Split channels into regular vs DM
  const regularChannels = channels.filter((c) => !c.is_dm);
  const dmChannels = channels.filter((c) => c.is_dm);

  const filteredChannels = regularChannels.filter((c) =>
    c.name.toLowerCase().includes(channelSearchQuery.toLowerCase()),
  );

  // Get team members who don't already have a DM channel open
  const dmMemberIds = new Set(
    dmChannels.flatMap((c) => c.dm_members || []).filter((id) => id !== userId),
  );

  // Total DMs unread count
  const totalDmUnread = dmChannels.reduce((sum, c) => sum + (unreadCounts[c.id] || 0), 0);

  return (
    <div
      style={{
        width: '230px',
        borderRight: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--ml-color-bg-surface, #fafafa)',
      }}
    >
      {/* Workspace Header */}
      <div
        style={{
          padding: '1rem 1.2rem',
          borderBottom: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '0.85rem',
              fontWeight: '800',
              color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
            }}
          >
            Team Chat
          </div>
          <div
            style={{
              fontSize: '0.65rem',
              color: 'var(--ml-color-success)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              marginTop: '0.2rem',
            }}
          >
            <div
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                background: 'var(--ml-color-success)',
              }}
            />
            {team?.length || 0} members
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.3rem',
          }}
        >
          <Lock size={10} color="var(--ml-color-success)" />
          <span
            title="Messages are stored encrypted, so the database does not show their text. The key is made from your organization id, which is not a secret, so Mind Light can read them. This is not end-to-end encryption."
            style={{
              fontSize: '0.55rem',
              color: 'var(--ml-color-success)',
              fontWeight: '700',
              letterSpacing: '0.5px',
            }}
          >
            Encrypted
          </span>
        </div>
      </div>

      {/* Channel Search */}
      <div style={{ padding: '0.5rem 0.6rem 0' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.35rem 0.6rem',
            background: 'var(--ml-color-bg-surface, var(--ml-color-border-subtle))',
            borderRadius: '8px',
          }}
        >
          <Search size={12} color="#999" />
          <input
            value={channelSearchQuery}
            onChange={(e) => setChannelSearchQuery(e.target.value)}
            placeholder="Search channels…"
            style={{
              flex: 1,
              background: 'none',
              border: 'none',
              outline: 'none',
              fontSize: '0.7rem',
              color: 'var(--ml-color-text-muted)',
            }}
          />
        </div>
      </div>

      {/* Channels List */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '0.5rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '0.5rem 0.7rem',
            marginBottom: '0.25rem',
          }}
        >
          <span
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-muted, #999)',
              letterSpacing: '1px',
              textTransform: 'uppercase',
            }}
          >
            Channels
          </span>
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setShowNewChannel(!showNewChannel)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--ml-color-text-muted, #999)',
              padding: '2px',
            }}
          >
            <Plus size={14} />
          </motion.button>
        </div>

        {/* New Channel Input */}
        <AnimatePresence>
          {showNewChannel && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              style={{ overflow: 'hidden', padding: '0 0.5rem', marginBottom: '0.5rem' }}
            >
              <div style={{ display: 'flex', gap: '0.3rem' }}>
                <input
                  value={newChannelName}
                  onChange={(e) => setNewChannelName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && onCreateChannel()}
                  placeholder="channel-name"
                  autoFocus
                  style={{
                    flex: 1,
                    padding: '0.4rem 0.6rem',
                    border: '1px solid rgba(212,175,55,0.3)',
                    borderRadius: '6px',
                    fontSize: '0.7rem',
                    outline: 'none',
                    background: 'var(--ml-color-surface-card, #fff)',
                  }}
                />
                <button
                  onClick={onCreateChannel}
                  style={{
                    padding: '0.4rem 0.6rem',
                    background: 'var(--ml-color-accent-gold)',
                    border: 'none',
                    borderRadius: '6px',
                    color: '#fff',
                    fontSize: '0.65rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  Add
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {filteredChannels.map((channel) => {
          const unread = unreadCounts[channel.id] || 0;
          const isActive = activeChannelId === channel.id;
          return (
            <ChannelListItem
              key={channel.id}
              channel={channel}
              unread={unread}
              isActive={isActive}
              confirm={confirm}
              onSelectChannel={onSelectChannel}
              onDeleteChannel={onDeleteChannel}
            />
          );
        })}

        {/* ── Direct Messages Section ── */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '0.5rem 0.7rem',
            marginTop: '1rem',
            marginBottom: '0.25rem',
          }}
        >
          <span
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-muted, #999)',
              letterSpacing: '1px',
              textTransform: 'uppercase',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            Direct Messages
            {totalDmUnread > 0 && (
              <span
                style={{
                  background: 'var(--ml-color-danger)',
                  color: '#fff',
                  fontSize: '0.5rem',
                  fontWeight: '800',
                  padding: '0.1rem 0.35rem',
                  borderRadius: '8px',
                  minWidth: '14px',
                  textAlign: 'center',
                }}
              >
                {totalDmUnread}
              </span>
            )}
          </span>
        </div>

        {/* Existing DM Channels */}
        {dmChannels.map((channel) => {
          const displayName = getDmDisplayName(channel, team, userId);
          const otherMemberId = (channel.dm_members || []).find((id) => id !== userId);
          const member = team?.find((m) => m.profile_id === otherMemberId);
          const unread = unreadCounts[channel.id] || 0;
          const isActive = activeChannelId === channel.id;
          const dmAvatarSrc = resolveProfileAvatarSrc({
            avatarUrl: member?.profiles?.avatar_url ?? null,
            fullName: displayName,
            email: member?.profiles?.email ?? null,
          });

          return (
            <DmChannelItem
              key={channel.id}
              channel={channel}
              displayName={displayName}
              dmAvatarSrc={dmAvatarSrc}
              unread={unread}
              isActive={isActive}
              onSelectChannel={onSelectChannel}
            />
          );
        })}

        {/* Team members without DM channels yet */}
        {(team || [])
          .filter(
            (m) =>
              m.profiles?.full_name && m.profile_id !== userId && !dmMemberIds.has(m.profile_id),
          )
          .slice(0, 8)
          .map((member) => {
            const teamMemberAvatarSrc = resolveProfileAvatarSrc({
              avatarUrl: member.profiles?.avatar_url ?? null,
              fullName: member.profiles?.full_name ?? null,
              email: member.profiles?.email ?? null,
            });
            return (
              <TeamMemberItem
                key={member.id}
                member={member}
                teamMemberAvatarSrc={teamMemberAvatarSrc}
                onOpenDM={onOpenDM}
                isOnline={isOnline(member.profile_id)}
              />
            );
          })}
      </div>
    </div>
  );
};

export default ChannelSidebar;
