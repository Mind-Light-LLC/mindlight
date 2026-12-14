import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, FileText, Pencil, Trash2, SmilePlus, Sparkles } from 'lucide-react';
import { resolveProfileAvatarSrc } from '@lib/profileAvatar';
import { safeExternalHref } from '@lib/url/safeExternalHref';
import { useSignedAssetUrl } from '@hooks/useSignedAssetUrl';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import { TEAM_CHAT_AGENTS, QUICK_REACTION_EMOJIS } from '../../../constants/teamChatAgents';
import {
  getMessageAgentKey,
  parseMessageMeta,
  userHasReacted,
} from '../../../utils/teamMessageMeta';
import { renderTeamMessageContent } from '../../../utils/renderTeamMessageContent';
import { renderText } from '@/features/phil';
import SystemEventMessage from './SystemEventMessage';
import EntityChip from './EntityChip';
import { formatTime, iconBtnStyle, actionBtnStyle, fileLinkStyle } from './messageBubbleStyles';

type MessageBubbleProps = {
  msg: {
    id: string;
    user_id: string;
    content?: string | null;
    created_at?: string;
    is_system?: boolean | null;
    file_metadata?: { name: string; url: string; type: string; source?: string } | null;
    message_meta?: unknown;
    _pending?: boolean;
  };
  userProfiles: Record<string, { full_name?: string; avatar_url?: string; email?: string }>;
  userId?: string;
  animateEntry?: boolean;
  onEdit?: (messageId: string, newContent: string) => void;
  onDelete?: (messageId: string, actorName: string) => void;
  onToggleReaction?: (messageId: string, emoji: string) => void;
};

function bringMessageToPhil(author: string, content: string): void {
  if (typeof window === 'undefined') return;
  const prompt = `From team chat (${author}): "${content}"`;
  const detail = { prompt, modeKey: 'team', submitImmediately: false };
  window.dispatchEvent(new CustomEvent('open-phil', { detail }));
}

const askPhilBtnStyle: React.CSSProperties = {
  ...iconBtnStyle,
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.25rem',
  fontSize: '0.7rem',
  fontWeight: 700,
};

const mentionBadgeStyle: React.CSSProperties = {
  fontSize: '0.58rem',
  fontWeight: 800,
  color: '#B8860B',
  background: 'rgba(212,175,55,0.16)',
  borderRadius: 999,
  padding: '0.05rem 0.4rem',
};

const MessageBubble = ({
  msg,
  userProfiles,
  userId,
  animateEntry = true,
  onEdit,
  onDelete,
  onToggleReaction,
}: MessageBubbleProps) => {
  const confirm = useConfirmDialog();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(msg.content || '');
  const [showReactions, setShowReactions] = useState(false);

  const agentKey = getMessageAgentKey(msg.message_meta);
  const agent = agentKey ? TEAM_CHAT_AGENTS[agentKey] : null;
  const profile = userProfiles[msg.user_id];
  const displayName = agent?.name || profile?.full_name || 'Team Member';
  const isOwnMessage = !agent && msg.user_id === userId;
  const meta = parseMessageMeta(msg.message_meta);
  const mentionsMe = !!userId && !isOwnMessage && (meta.mentions ?? []).includes(userId);
  const fileUrl = safeExternalHref(useSignedAssetUrl(msg.file_metadata?.url));

  if (msg.is_system) {
    if (meta.system) return <SystemEventMessage event={meta.system} createdAt={msg.created_at} />;
    return (
      <motion.div
        initial={animateEntry ? { opacity: 0, y: 6 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={animateEntry ? undefined : { duration: 0 }}
        style={{
          padding: '0.5rem 1rem',
          background: 'rgba(212,175,55,0.06)',
          borderRadius: '8px',
          fontSize: '0.75rem',
          color: 'var(--ml-color-text-muted, #999)',
          textAlign: 'center',
        }}
      >
        {msg.content}
      </motion.div>
    );
  }

  const avatarSrc = agent
    ? null
    : resolveProfileAvatarSrc({
        avatarUrl: profile?.avatar_url,
        fullName: profile?.full_name,
        email: profile?.email,
      });

  const handleSaveEdit = () => {
    if (draft.trim() && draft.trim() !== msg.content) onEdit?.(msg.id, draft.trim());
    setEditing(false);
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: 'Remove message?',
      message: 'This message will be removed for everyone in the channel.',
      confirmLabel: 'Remove',
      variant: 'danger',
    });
    if (ok) onDelete?.(msg.id, profile?.full_name || 'A team member');
  };

  const reactionEntries = Object.entries(meta.reactions ?? {}).filter(([, ids]) => ids.length > 0);
  const nameColor = agent
    ? agent.color
    : isOwnMessage
      ? 'var(--ml-color-accent-gold, #B8860B)'
      : 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))';

  return (
    <motion.div
      initial={animateEntry ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: msg._pending ? 0.6 : 1, y: 0 }}
      transition={animateEntry ? undefined : { duration: 0 }}
      style={{
        display: 'flex',
        gap: '0.75rem',
        padding: '0.4rem 0.5rem',
        borderRadius: '12px',
        borderLeft: mentionsMe ? '3px solid var(--ml-color-accent-gold)' : '3px solid transparent',
        background: mentionsMe ? 'rgba(212,175,55,0.06)' : 'transparent',
      }}
      onMouseEnter={(e) =>
        (e.currentTarget.style.backgroundColor = mentionsMe
          ? 'rgba(212,175,55,0.1)'
          : 'rgba(0,0,0,0.02)')
      }
      onMouseLeave={(e) => {
        e.currentTarget.style.backgroundColor = mentionsMe
          ? 'rgba(212,175,55,0.06)'
          : 'transparent';
        setShowReactions(false);
      }}
    >
      {agent ? (
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: `${agent.color}22`,
            color: agent.color,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 800,
            flexShrink: 0,
          }}
        >
          {agent.initial}
        </div>
      ) : (
        <img
          src={avatarSrc || undefined}
          alt={displayName}
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            objectFit: 'cover',
            flexShrink: 0,
            border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.05))',
          }}
        />
      )}

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.85rem', fontWeight: 800, color: nameColor }}>
            {displayName}
          </span>
          <span style={{ fontSize: '0.65rem', color: 'var(--ml-color-text-muted)' }}>
            {formatTime(msg.created_at)}
          </span>
          {meta.edited && (
            <span
              style={{
                fontSize: '0.6rem',
                color: 'var(--ml-color-text-muted)',
                fontStyle: 'italic',
              }}
            >
              (edited)
            </span>
          )}
          {mentionsMe && <span style={mentionBadgeStyle}>mentioned you</span>}
        </div>

        {editing ? (
          <div style={{ marginTop: '0.35rem' }}>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              style={{
                width: '100%',
                borderRadius: 10,
                border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.1))',
                padding: '0.5rem',
                fontFamily: '"Manrope", sans-serif',
                fontSize: '0.88rem',
              }}
            />
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.35rem' }}>
              <button
                type="button"
                onClick={handleSaveEdit}
                style={actionBtnStyle('var(--ml-color-accent-gold)', '#fff')}
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                style={actionBtnStyle(
                  'var(--ml-color-border-subtle)',
                  'var(--ml-color-text-primary)',
                )}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          msg.content && (
            <div
              style={{
                fontSize: '0.88rem',
                color: 'var(--ml-color-text-primary)',
                marginTop: '0.1rem',
                lineHeight: 1.5,
                wordBreak: 'break-word',
              }}
            >
              {agent ? renderText(msg.content) : renderTeamMessageContent(msg.content)}
            </div>
          )
        )}

        {msg.file_metadata && fileUrl && (
          <div style={{ marginTop: '0.5rem' }}>
            {msg.file_metadata.type?.startsWith('image/') ? (
              <a href={fileUrl} target="_blank" rel="noopener noreferrer">
                <img
                  src={fileUrl}
                  alt={msg.file_metadata.name}
                  style={{
                    maxHeight: 200,
                    maxWidth: '100%',
                    borderRadius: 12,
                    border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
                  }}
                />
              </a>
            ) : (
              <a href={fileUrl} target="_blank" rel="noopener noreferrer" style={fileLinkStyle}>
                {msg.file_metadata.source === 'cloud_link' ? (
                  <ExternalLink size={16} color="var(--ml-color-accent-gold)" />
                ) : (
                  <FileText size={16} color="var(--ml-color-accent-gold)" />
                )}
                {msg.file_metadata.name}
              </a>
            )}
          </div>
        )}

        {(meta.chips?.length ?? 0) > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.5rem' }}>
            {meta.chips!.map((chip, i) => (
              <EntityChip key={`${chip.kind}-${chip.id ?? i}`} chip={chip} />
            ))}
          </div>
        )}

        {reactionEntries.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.45rem' }}>
            {reactionEntries.map(([emoji, ids]) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onToggleReaction?.(msg.id, emoji)}
                style={{
                  border:
                    userId && userHasReacted(meta, emoji, userId)
                      ? '1px solid var(--team-accent, #6366f1)'
                      : '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
                  background: 'rgba(0,0,0,0.03)',
                  borderRadius: 999,
                  padding: '0.15rem 0.5rem',
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                }}
              >
                {emoji} {ids.length}
              </button>
            ))}
          </div>
        )}

        {!editing && (
          <div
            style={{ display: 'flex', gap: '0.35rem', marginTop: '0.35rem', alignItems: 'center' }}
          >
            <button
              type="button"
              title="Add reaction"
              onClick={() => setShowReactions((v) => !v)}
              style={iconBtnStyle}
            >
              <SmilePlus size={14} />
            </button>
            {!agent && msg.content && (
              <button
                type="button"
                data-testid="message-ask-phil"
                title="Bring this message to Phil"
                onClick={() => bringMessageToPhil(displayName, msg.content || '')}
                style={askPhilBtnStyle}
              >
                <Sparkles size={12} aria-hidden /> Ask Phil
              </button>
            )}
            {isOwnMessage && (
              <>
                <button
                  type="button"
                  title="Edit"
                  onClick={() => {
                    setDraft(msg.content || '');
                    setEditing(true);
                  }}
                  style={iconBtnStyle}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  title="Remove"
                  onClick={() => void handleDelete()}
                  style={iconBtnStyle}
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
            {showReactions &&
              QUICK_REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onToggleReaction?.(msg.id, emoji);
                    setShowReactions(false);
                  }}
                  style={iconBtnStyle}
                >
                  {emoji}
                </button>
              ))}
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default React.memo(MessageBubble);
