import { AnimatePresence, motion } from 'framer-motion';
import { Archive, Lock, Trash2 } from 'lucide-react';

import { neutralGlass } from '@styles/accentGlass';
import type { Campaign } from './CampaignCard.types';

interface CampaignCardMenuProps {
  open: boolean;
  campaign?: Campaign;
  canArchive: boolean;
  canDelete: boolean;
  onArchive?: (campaign?: Campaign) => void;
  onDelete?: (campaign?: Campaign) => void;
  onClose: () => void;
}

export const CampaignCardMenu = ({
  open,
  campaign,
  canArchive,
  canDelete,
  onArchive,
  onDelete,
  onClose,
}: CampaignCardMenuProps) => (
  <AnimatePresence>
    {open && (
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -10 }}
        transition={{ duration: 0.15 }}
        onClick={(event) => event.stopPropagation()}
        style={{
          position: 'absolute',
          top: '100%',
          right: 0,
          marginTop: '0.5rem',
          ...neutralGlass(),
          border: '1px solid rgba(0,0,0,0.08)',
          borderRadius: '12px',
          boxShadow: '0 10px 40px rgba(0,0,0,0.1)',
          padding: '0.5rem',
          minWidth: '180px',
          zIndex: 100,
        }}
      >
        {canArchive ? (
          <motion.button
            whileHover={{ background: 'rgba(0,0,0,0.04)' }}
            onClick={(event) => {
              event.stopPropagation();
              onClose();
              onArchive?.(campaign);
            }}
            style={{
              width: '100%',
              padding: '0.75rem 1rem',
              background: 'transparent',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              fontSize: '0.875rem',
              fontWeight: '600',
              color: 'var(--ml-color-text-muted, #666)',
              textAlign: 'left',
              transition: 'all 0.15s',
            }}
          >
            <Archive size={16} />
            <span>Archive Campaign</span>
          </motion.button>
        ) : (
          <div
            style={{
              width: '100%',
              padding: '0.75rem 1rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              fontSize: '0.875rem',
              fontWeight: '600',
              color: 'var(--ml-color-text-muted, #ccc)',
              opacity: 0.5,
            }}
          >
            <Archive size={16} />
            <span>Archive Campaign</span>
            <Lock size={12} style={{ marginLeft: 'auto' }} />
          </div>
        )}
        <div style={{ height: '1px', background: 'rgba(0,0,0,0.06)', margin: '0.5rem 0' }} />
        {canDelete ? (
          <motion.button
            whileHover={{ background: 'rgba(239, 68, 68, 0.1)' }}
            onClick={(event) => {
              event.stopPropagation();
              onClose();
              onDelete?.(campaign);
            }}
            style={{
              width: '100%',
              padding: '0.75rem 1rem',
              background: 'transparent',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              fontSize: '0.875rem',
              fontWeight: '600',
              color: 'var(--ml-color-status-danger, #ef4444)',
              textAlign: 'left',
              transition: 'all 0.15s',
            }}
          >
            <Trash2 size={16} />
            <span>Delete Campaign</span>
          </motion.button>
        ) : (
          <div
            style={{
              width: '100%',
              padding: '0.75rem 1rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              fontSize: '0.875rem',
              fontWeight: '600',
              color: 'var(--ml-color-status-danger, #fca5a5)',
              opacity: 0.5,
            }}
          >
            <Trash2 size={16} />
            <span>Delete Campaign</span>
            <Lock size={12} style={{ marginLeft: 'auto' }} />
          </div>
        )}
      </motion.div>
    )}
  </AnimatePresence>
);
