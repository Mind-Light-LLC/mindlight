import React from 'react';
import { MapPin } from 'lucide-react';
import { FONT } from './helpers';

interface ResultItemProps {
  text: string;
  query: string;
  onClick: () => void;
  isLast: boolean;
}

// ── Result Item ─────────────────────────────────────────────────────────
const ResultItem = ({ text, query, onClick, isLast }: ResultItemProps) => {
  const highlight = (str, q) => {
    if (!q || q.length < 2) return str;
    const idx = str.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return str;
    return (
      <>
        {str.slice(0, idx)}
        <strong style={{ fontWeight: '700', color: '#1a1a1a' }}>
          {str.slice(idx, idx + q.length)}
        </strong>
        {str.slice(idx + q.length)}
      </>
    );
  };

  return (
    <div
      onClick={onClick}
      style={{
        padding: '0.7rem 1rem',
        cursor: 'pointer',
        borderBottom: isLast ? 'none' : '1px solid rgba(0,0,0,0.04)',
        display: 'flex',
        alignItems: 'center',
        gap: '0.7rem',
        transition: 'background 0.15s',
        fontSize: '0.82rem',
        fontWeight: '450',
        color: '#444',
        lineHeight: '1.4',
        fontFamily: FONT,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = 'rgba(212,175,55,0.04)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = '#fff';
      }}
    >
      <MapPin size={14} color="#D4AF37" style={{ flexShrink: 0, opacity: 0.6 }} />
      <span>{highlight(text, query)}</span>
    </div>
  );
};

export default ResultItem;
