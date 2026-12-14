import React from 'react';
import { motion } from 'framer-motion';
import { MessageSquare, Trash2 } from 'lucide-react';
import { formatChannelLabel } from '../../../../utils/formatChannelLabel';

interface ChannelListItemProps {
  channel: any;
  unread: number;
  isActive: boolean;
  confirm: (options: any) => Promise<boolean>;
  onSelectChannel: (channelId: any) => void;
  onDeleteChannel: (channelId: any) => void;
}

const ChannelListItem = ({
  channel,
  unread,
  isActive,
  confirm,
  onSelectChannel,
  onDeleteChannel,
}: ChannelListItemProps) => {
  return (
    <motion.button
      whileHover={{ backgroundColor: 'rgba(0,0,0,0.04)' }}
      onClick={() => onSelectChannel(channel.id)}
      style={{
        width: '100%',
        padding: '0.5rem 0.7rem',
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        background: isActive ? 'rgba(212,175,55,0.1)' : 'transparent',
        border: 'none',
        borderRadius: '8px',
        cursor: 'pointer',
        color: isActive ? '#B8860B' : 'var(--ml-color-text-muted)',
        fontSize: '0.8rem',
        fontWeight: isActive ? '700' : '500',
        textAlign: 'left',
        marginBottom: '2px',
      }}
    >
      <MessageSquare size={14} color={isActive ? '#B8860B' : '#999'} />
      <span style={{ flex: 1 }}>{formatChannelLabel(channel.name)}</span>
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
      {!channel.is_default && isActive && (
        <motion.button
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          onClick={(e) => {
            e.stopPropagation();
            confirm({
              title: 'Delete channel?',
              message: `Delete ${formatChannelLabel(channel.name)}? Existing messages in this channel may become inaccessible.`,
              confirmLabel: 'Delete Channel',
              cancelLabel: 'Keep Channel',
              variant: 'danger',
            }).then((confirmed) => {
              if (!confirmed) return;
              onDeleteChannel(channel.id);
            });
          }}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: '#ccc',
            padding: '2px',
          }}
        >
          <Trash2 size={12} />
        </motion.button>
      )}
    </motion.button>
  );
};

export default ChannelListItem;
