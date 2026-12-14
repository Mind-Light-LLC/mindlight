import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface GrantCardFitStripProps {
  topReason?: string | null;
  topWarning?: string | null;
  hasDealbreaker: boolean;
}

const GrantCardFitStrip = ({ topReason, topWarning, hasDealbreaker }: GrantCardFitStripProps) => {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.3rem',
        marginBottom: '0.85rem',
      }}
    >
      {topReason && !hasDealbreaker && (
        <div
          style={{
            fontSize: '0.7rem',
            color: 'var(--ml-color-text-primary, #374151)',
            lineHeight: 1.4,
            padding: '0.4rem 0.55rem',
            background: 'rgba(15, 23, 42, 0.03)',
            borderRadius: '8px',
            borderLeft: '3px solid rgba(34, 197, 94, 0.45)',
          }}
        >
          {topReason}
        </div>
      )}
      {topWarning && (
        <div
          style={{
            fontSize: '0.7rem',
            color: hasDealbreaker
              ? 'var(--ml-color-text-primary, #b91c1c)'
              : 'var(--ml-color-text-primary, #92400e)',
            lineHeight: 1.4,
            padding: '0.4rem 0.55rem',
            background: hasDealbreaker ? 'rgba(220, 38, 38, 0.08)' : 'rgba(217, 119, 6, 0.08)',
            borderRadius: '8px',
            borderLeft: hasDealbreaker
              ? '3px solid rgba(220, 38, 38, 0.55)'
              : '3px solid rgba(217, 119, 6, 0.5)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.35rem',
          }}
        >
          <AlertTriangle size={11} style={{ marginTop: 2, flexShrink: 0 }} />
          <span>{topWarning}</span>
        </div>
      )}
    </div>
  );
};

export default GrantCardFitStrip;
