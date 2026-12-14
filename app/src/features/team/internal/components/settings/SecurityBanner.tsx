import React from 'react';
import { motion } from 'framer-motion';
import { Fingerprint, ShieldCheck, Eye } from 'lucide-react';
import { ROLE_COLORS, canManageTeamRoster } from './constants';

export const SecurityBanner = ({ userRole, userName, userEmail }) => {
  const roleColor = ROLE_COLORS[userRole] || '#888';
  const canManageMembers = canManageTeamRoster(userRole);

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '1rem 1.5rem',
        background: 'linear-gradient(135deg, rgba(0,0,0,0.03), rgba(0,0,0,0.01))',
        border: `1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))`,
        borderRadius: '16px',
        marginBottom: '1.5rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <div
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: `${roleColor}15`,
            border: `2px solid ${roleColor}40`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Fingerprint size={20} color={roleColor} />
        </div>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span
              style={{
                fontSize: '0.85rem',
                fontWeight: '700',
                color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
              }}
            >
              Authenticated as {userName || 'Unknown'}
            </span>
            <span
              style={{
                fontSize: '0.6rem',
                fontWeight: '800',
                padding: '0.15rem 0.5rem',
                borderRadius: '6px',
                background: `${roleColor}18`,
                color: roleColor,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}
            >
              {(userRole || 'staff').replace(/_/g, ' ')}
            </span>
          </div>
          <div
            style={{
              fontSize: '0.72rem',
              color: 'var(--ml-color-text-muted, #888)',
              marginTop: '0.15rem',
            }}
          >
            {userEmail}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        {canManageMembers ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.72rem',
              color: 'var(--ml-color-text-muted, #666)',
              fontWeight: '600',
            }}
          >
            <ShieldCheck size={14} />
            Can manage members below your privilege tier only
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.72rem',
              color: 'var(--ml-color-text-muted, #666)',
              fontWeight: '600',
            }}
          >
            <Eye size={14} />
            Can manage members below your tier only
          </div>
        )}
        <div
          style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            background: 'var(--ml-color-success)',
            boxShadow: '0 0 6px rgba(34,197,94,0.5)',
          }}
        />
      </div>
    </motion.div>
  );
};
