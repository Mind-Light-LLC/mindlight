import React from 'react';

import { FONT } from './constants';

const ProgressBar = ({ filled, total }) => {
  const pct = Math.min((filled / total) * 100, 100);
  const isFull = filled >= total;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', width: '100%' }}>
      <div
        style={{
          flex: 1,
          height: '6px',
          borderRadius: '3px',
          background: 'rgba(0,0,0,0.06)',
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            borderRadius: '3px',
            background: isFull
              ? 'linear-gradient(90deg, var(--ml-color-success, #10b981), #059669)'
              : 'linear-gradient(90deg, var(--ml-accent-volunteers, #7c3aed), var(--ml-accent-volunteers, #7c3aed))',
            transition: 'width 0.4s ease',
          }}
        />
      </div>
      <span
        style={{
          fontSize: '0.75rem',
          fontWeight: '700',
          color: isFull ? 'var(--ml-color-success, #10b981)' : 'var(--ml-color-text-muted, #555)',
          fontFamily: FONT,
          whiteSpace: 'nowrap',
        }}
      >
        {filled}/{total}
      </span>
    </div>
  );
};

export default ProgressBar;
