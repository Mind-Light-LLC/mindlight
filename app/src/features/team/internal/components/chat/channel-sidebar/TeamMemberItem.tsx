import React from 'react';
import { motion } from 'framer-motion';

interface TeamMemberItemProps {
  member: any;
  teamMemberAvatarSrc: string;
  onOpenDM: (profileId: any) => void;
  isOnline?: boolean;
}

const TeamMemberItem = ({
  member,
  teamMemberAvatarSrc,
  onOpenDM,
  isOnline,
}: TeamMemberItemProps) => {
  // Live presence wins when provided; fall back to stored membership status.
  const online = isOnline ?? member.status === 'active';
  return (
    <motion.button
      whileHover={{ backgroundColor: 'rgba(0,0,0,0.04)' }}
      onClick={() => onOpenDM(member.profile_id)}
      style={{
        width: '100%',
        padding: '0.4rem 0.7rem',
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        background: 'transparent',
        border: 'none',
        borderRadius: '8px',
        cursor: 'pointer',
        color: 'var(--ml-color-text-muted)',
        fontSize: '0.78rem',
        textAlign: 'left',
      }}
    >
      <img
        src={teamMemberAvatarSrc}
        alt={member.profiles.full_name}
        style={{
          width: '22px',
          height: '22px',
          borderRadius: '50%',
          objectFit: 'cover',
          flexShrink: 0,
        }}
      />
      <span
        style={{
          flex: 1,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {member.profiles.full_name}
      </span>
      <div
        title={online ? 'Online' : 'Offline'}
        style={{
          width: '8px',
          height: '8px',
          borderRadius: '50%',
          background: online ? 'var(--ml-color-success)' : 'var(--ml-color-text-muted)',
          flexShrink: 0,
        }}
      />
    </motion.button>
  );
};

export default TeamMemberItem;
