import React from 'react';
import { motion } from 'framer-motion';

interface DmChannelItemProps {
  channel: any;
  displayName: string;
  dmAvatarSrc: string;
  unread: number;
  isActive: boolean;
  onSelectChannel: (channelId: any) => void;
}

const DmChannelItem = ({
  channel,
  displayName,
  dmAvatarSrc,
  unread,
  isActive,
  onSelectChannel,
}: DmChannelItemProps) => {
  return (
    <motion.button
      whileHover={{ backgroundColor: 'rgba(0,0,0,0.04)' }}
      onClick={() => onSelectChannel(channel.id)}
      style={{
        width: '100%',
        padding: '0.4rem 0.7rem',
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        background: isActive ? 'rgba(59,130,246,0.08)' : 'transparent',
        border: 'none',
        borderRadius: '8px',
        cursor: 'pointer',
        color: isActive ? '#2563eb' : 'var(--ml-color-text-muted)',
        fontSize: '0.78rem',
        fontWeight: isActive ? '700' : '500',
        textAlign: 'left',
        marginBottom: '2px',
      }}
    >
      <img
        src={dmAvatarSrc}
        alt={displayName}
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
        {displayName}
      </span>
      {unread > 0 && (
        <span
          style={{
            background: 'var(--ml-color-danger)',
            color: '#fff',
            fontSize: '0.55rem',
            fontWeight: '800',
            padding: '0.15rem 0.4rem',
            borderRadius: '10px',
            minWidth: '16px',
            textAlign: 'center',
          }}
        >
          {unread}
        </span>
      )}
    </motion.button>
  );
};

export default DmChannelItem;
