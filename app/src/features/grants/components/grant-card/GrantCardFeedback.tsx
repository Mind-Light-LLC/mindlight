import React from 'react';
import { ThumbsUp, ThumbsDown } from 'lucide-react';
import type { GrantCardGrant } from './types';

interface GrantCardFeedbackProps {
  grant: GrantCardGrant;
  onFeedback?: (
    grant: GrantCardGrant,
    interactionType: string,
    outcomeValue: number,
    implicitMeta?: Record<string, unknown>,
  ) => void;
}

const GrantCardFeedback = ({ grant, onFeedback }: GrantCardFeedbackProps) => {
  return (
    <div
      style={{
        display: 'flex',
        gap: '0.35rem',
        paddingTop: '0.65rem',
        borderTop: '1px solid rgba(0,0,0,0.04)',
        justifyContent: 'flex-end',
      }}
    >
      <button
        type="button"
        title="Not a fit — tune recommendations"
        aria-label="Not a fit — tune recommendations"
        onClick={(e) => {
          e.stopPropagation();
          onFeedback(grant, 'dismiss', -1.0);
        }}
        style={{
          padding: '0.35rem 0.5rem',
          background: 'transparent',
          border: '1px solid rgba(239, 68, 68, 0.18)',
          borderRadius: '8px',
          color: '#ef4444',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '0.25rem',
          fontSize: '0.62rem',
          fontWeight: '600',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(239, 68, 68, 0.05)')}
        onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
      >
        <ThumbsDown size={12} />
      </button>
      <button
        type="button"
        title="Helpful match"
        aria-label="Helpful match"
        onClick={(e) => {
          e.stopPropagation();
          onFeedback(grant, 'save', 0.8);
        }}
        style={{
          padding: '0.35rem 0.5rem',
          background: 'rgba(34, 197, 94, 0.08)',
          border: '1px solid rgba(34, 197, 94, 0.2)',
          borderRadius: '8px',
          color: '#15803d',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '0.25rem',
          fontSize: '0.62rem',
          fontWeight: '700',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(34, 197, 94, 0.12)')}
        onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(34, 197, 94, 0.08)')}
      >
        <ThumbsUp size={12} />
      </button>
    </div>
  );
};

export default GrantCardFeedback;
