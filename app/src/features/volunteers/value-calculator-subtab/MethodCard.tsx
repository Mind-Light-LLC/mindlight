import React from 'react';
import { Check } from 'lucide-react';

import { FONT } from './constants';

// ── Method Card ─────────────────────────────────────────────────────────
export const MethodCard = ({ title, subtitle, rate, isSelected, onClick, icon, color }) => {
  const Icon = icon;
  return (
    <button
      onClick={onClick}
      style={{
        flex: 1,
        minWidth: '200px',
        padding: '1.5rem',
        borderRadius: '16px',
        border: isSelected ? `2px solid ${color}` : '2px solid rgba(0,0,0,0.06)',
        background: isSelected ? `${color}08` : 'var(--ml-glass-surface-bg, #fff)',
        cursor: 'pointer',
        textAlign: 'left',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        transition: 'all 0.25s ease',
        position: 'relative',
        boxShadow: isSelected ? `0 4px 20px ${color}15` : '0 2px 8px rgba(0,0,0,0.03)',
        fontFamily: FONT,
      }}
    >
      {isSelected && (
        <div
          style={{
            position: 'absolute',
            top: '0.75rem',
            right: '0.75rem',
            width: '24px',
            height: '24px',
            borderRadius: '50%',
            background: color,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Check size={14} color="#fff" />
        </div>
      )}
      <div
        style={{
          width: '44px',
          height: '44px',
          borderRadius: '12px',
          background: `${color}12`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={22} color={color} />
      </div>
      <div>
        <div
          style={{
            fontSize: '0.95rem',
            fontWeight: '800',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            marginBottom: '0.2rem',
          }}
        >
          {title}
        </div>
        <div style={{ fontSize: '0.75rem', color: '#888', lineHeight: '1.4' }}>{subtitle}</div>
      </div>
      {rate !== null && (
        <div
          style={{
            fontSize: '1.5rem',
            fontWeight: '900',
            color: color,
            fontFamily: FONT,
            letterSpacing: '-0.02em',
          }}
        >
          ${rate.toFixed(2)}
          <span style={{ fontSize: '0.7rem', fontWeight: '600', color: '#888' }}>/hr</span>
        </div>
      )}
    </button>
  );
};
