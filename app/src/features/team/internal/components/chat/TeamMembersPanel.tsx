import React from 'react';
import { motion } from 'framer-motion';
import { resolveProfileAvatarSrc } from '@lib/profileAvatar';

interface TeamMember {
  id: string;
  profile_id: string;
  profiles?: {
    full_name?: string | null;
    avatar_url?: string | null;
    email?: string | null;
  };
}

interface TeamMembersPanelProps {
  team: TeamMember[];
  userId: string | undefined;
  onOpenDM: (targetUserId: string) => void;
  onClose: () => void;
}

const TeamMembersPanel = ({ team, userId, onOpenDM, onClose }: TeamMembersPanelProps) => {
  const members = (team || []).filter((m) => m.profile_id && m.profile_id !== userId);

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        style={{
          position: 'absolute',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.18)',
          zIndex: 20,
        }}
      />
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 320 }}
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          width: 'min(320px, 90vw)',
          background: 'var(--ml-color-surface-card, #fff)',
          borderLeft: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
          zIndex: 21,
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '-8px 0 32px rgba(0,0,0,0.08)',
        }}
      >
        <div
          style={{
            padding: '1rem 1.1rem',
            borderBottom: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
            fontWeight: '800',
            fontSize: '0.9rem',
          }}
        >
          Message a teammate
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '0.5rem' }}>
          {members.map((member) => {
            const name = member.profiles?.full_name || 'Team Member';
            const avatarSrc = resolveProfileAvatarSrc({
              avatarUrl: member.profiles?.avatar_url ?? null,
              fullName: name,
              email: member.profiles?.email ?? null,
            });
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => {
                  onOpenDM(member.profile_id);
                  onClose();
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  padding: '0.65rem 0.75rem',
                  border: 'none',
                  background: 'transparent',
                  borderRadius: '10px',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(99, 102, 241, 0.06)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                }}
              >
                <img
                  src={avatarSrc}
                  alt={name}
                  style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover' }}
                />
                <span
                  style={{
                    fontWeight: '700',
                    fontSize: '0.85rem',
                    color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                  }}
                >
                  {name}
                </span>
              </button>
            );
          })}
          {members.length === 0 && (
            <p
              style={{
                padding: '1rem',
                color: 'var(--ml-color-text-muted, #999)',
                fontSize: '0.8rem',
                margin: 0,
              }}
            >
              No other team members yet.
            </p>
          )}
        </div>
      </motion.div>
    </>
  );
};

export default TeamMembersPanel;
