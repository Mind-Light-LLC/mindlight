import React from 'react';
import { PRESET_AMOUNTS } from './constants';

interface AmountSelectorProps {
  amount: number;
  setAmount: (val: number) => void;
}

const AmountSelector = ({ amount, setAmount }: AmountSelectorProps) => {
  return (
    <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
      {PRESET_AMOUNTS.map((val) => (
        <button
          key={val}
          onClick={() => setAmount(val)}
          style={{
            flex: '1 1 calc(33.333% - 0.5rem)',
            padding: '0.6rem',
            borderRadius: '8px',
            border: amount === val ? '2px solid #D4AF37' : '1px solid #333',
            background: amount === val ? '#D4AF37' : 'transparent',
            fontWeight: 'bold',
            color: amount === val ? '#000' : '#888',
            cursor: 'pointer',
            fontFamily: 'Manrope, sans-serif',
            fontSize: '0.9rem',
          }}
        >
          ${val}
        </button>
      ))}
    </div>
  );
};

export default AmountSelector;
