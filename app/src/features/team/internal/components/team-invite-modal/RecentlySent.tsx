import React from 'react';
import { Mail } from 'lucide-react';

interface SentInvite {
  email: string;
  role: string;
}

interface RecentlySentProps {
  sent: SentInvite[];
}

const RecentlySent = ({ sent }: RecentlySentProps) => {
  return (
    <div style={{ marginTop: '1.5rem' }}>
      <div
        style={{
          fontSize: '0.7rem',
          fontWeight: '700',
          color: 'var(--ml-color-text-muted, #888)',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
          marginBottom: '0.75rem',
        }}
      >
        Recently Invited
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {sent.map((s, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.6rem 0.8rem',
              background: 'rgba(34,197,94,0.05)',
              borderRadius: '10px',
              border: '1px solid rgba(34,197,94,0.1)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  background: 'rgba(34,197,94,0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Mail size={12} color="#22c55e" />
              </div>
              <span
                style={{
                  fontSize: '0.8rem',
                  fontWeight: '600',
                  color: 'var(--ml-color-text-primary)',
                }}
              >
                {s.email}
              </span>
            </div>
            <span
              style={{
                fontSize: '0.65rem',
                fontWeight: '700',
                color: '#22c55e',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}
            >
              Sent ✓
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default RecentlySent;
