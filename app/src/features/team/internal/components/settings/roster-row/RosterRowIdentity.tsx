import React from 'react';
import { Lock } from 'lucide-react';

export interface RosterRowIdentityProps {
  name: string;
  email: string;
  isPending: boolean;
  isProtected: boolean;
  isSelf: boolean;
  memberRoleColor: string;
}

/**
 * The left half of a roster row: avatar with the protected-shield overlay, the
 * name with its YOU and PENDING INVITE marks, and the email. Split out of
 * RosterRow on 2026-09-02 when the receipt-door migration nudged that file over
 * the 300-line soft target; nothing here changed.
 */
export const RosterRowIdentity = ({
  name,
  email,
  isPending,
  isProtected,
  isSelf,
  memberRoleColor,
}: RosterRowIdentityProps) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flex: 1 }}>
    <div
      style={{
        width: '40px',
        height: '40px',
        borderRadius: '50%',
        background: isPending ? 'var(--ml-glass-surface-bg)' : `${memberRoleColor}15`,
        border: isProtected ? `2px solid ${memberRoleColor}30` : 'none',
        color: isPending ? 'var(--ml-color-text-muted)' : memberRoleColor,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: '700',
        fontSize: '1.1rem',
        position: 'relative',
      }}
    >
      {name.charAt(0).toUpperCase()}
      {/* Protected shield overlay */}
      {isProtected && (
        <div
          style={{
            position: 'absolute',
            bottom: '-2px',
            right: '-4px',
            width: '18px',
            height: '18px',
            borderRadius: '50%',
            background: 'var(--ml-color-surface-card, #fff)',
            border: '2px solid var(--ml-color-border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Lock size={9} color="#999" />
        </div>
      )}
    </div>
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <div
          style={{
            fontWeight: '700',
            fontSize: '0.95rem',
            color: isPending ? '#888' : 'var(--ml-media-overlay-dark)',
          }}
        >
          {name}
        </div>
        {isSelf && (
          <span
            style={{
              fontSize: '0.6rem',
              padding: '0.15rem 0.4rem',
              background: 'rgba(59,130,246,0.1)',
              color: '#3B82F6',
              borderRadius: '6px',
              fontWeight: '700',
            }}
          >
            YOU
          </span>
        )}
        {isPending && (
          <span
            style={{
              fontSize: '0.65rem',
              padding: '0.15rem 0.5rem',
              background: 'color-mix(in srgb, var(--ml-color-warning) 20%, transparent)',
              color: 'var(--ml-color-warning)',
              borderRadius: '10px',
              fontWeight: '700',
            }}
          >
            PENDING INVITE
          </span>
        )}
      </div>
      <div style={{ fontSize: '0.8rem', color: 'var(--ml-color-text-muted, #888)' }}>{email}</div>
    </div>
  </div>
);
