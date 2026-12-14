import React from 'react';
import { ToggleLeft, ToggleRight } from 'lucide-react';

import { FONT } from './constants';

const Toggle = ({ on, onToggle, label }) => (
  <div
    style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '0.75rem 0',
      borderBottom: '1px solid rgba(0,0,0,0.04)',
    }}
  >
    <span
      style={{
        fontSize: '0.85rem',
        color: 'var(--ml-color-text-primary, #1a1a1a)',
        fontFamily: FONT,
        fontWeight: '500',
      }}
    >
      {label}
    </span>
    <button
      onClick={onToggle}
      style={{
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        color: on ? 'var(--ml-color-success, #10b981)' : '#ccc',
        display: 'flex',
        alignItems: 'center',
        padding: '2px',
      }}
    >
      {on ? <ToggleRight size={28} /> : <ToggleLeft size={28} />}
    </button>
  </div>
);

export default Toggle;
