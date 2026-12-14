import React from 'react';

import { FONT } from './constants';

const SettingsSection = ({ icon, title, children }) => {
  const Icon = icon;
  return (
    <div
      style={{
        background: 'var(--ml-glass-surface-bg, #fff)',
        borderRadius: '14px',
        border: '1px solid rgba(0,0,0,0.06)',
        padding: '1.5rem',
        fontFamily: FONT,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          margin: 0,
          marginBottom: '1rem',
        }}
      >
        {Icon && <Icon size={18} color="var(--ml-accent-volunteers, #7c3aed)" />}
        <h4
          style={{
            margin: 0,
            fontSize: '0.95rem',
            fontWeight: '800',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            fontFamily: FONT,
          }}
        >
          {title}
        </h4>
      </div>
      {children}
    </div>
  );
};

export default SettingsSection;
