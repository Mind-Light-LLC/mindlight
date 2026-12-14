import React from 'react';
import { coverFeeCopy } from './constants';

interface CoverFeeToggleProps {
  coverFee: boolean;
  setCoverFee: (val: boolean) => void;
  fee: number;
  /** What the donor's card will be charged, with or without the fee. */
  finalAmount: number;
}

const CoverFeeToggle = ({ coverFee, setCoverFee, fee, finalAmount }: CoverFeeToggleProps) => {
  const copy = coverFeeCopy(coverFee, fee, finalAmount);
  return (
    <div
      role="switch"
      aria-checked={coverFee}
      tabIndex={0}
      onClick={() => setCoverFee(!coverFee)}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          setCoverFee(!coverFee);
        }
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.8rem',
        padding: '0.8rem 1rem',
        marginBottom: '1.5rem',
        background: coverFee ? 'rgba(39, 174, 96, 0.08)' : 'rgba(255,255,255,0.02)',
        border: coverFee ? '1px solid rgba(39, 174, 96, 0.2)' : '1px solid rgba(255,255,255,0.08)',
        borderRadius: '10px',
        cursor: 'pointer',
        transition: 'all 0.3s ease',
        userSelect: 'none',
      }}
    >
      <div
        style={{
          width: '36px',
          height: '20px',
          borderRadius: '10px',
          background: coverFee ? '#27AE60' : '#333',
          position: 'relative',
          transition: 'background 0.3s ease',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: '14px',
            height: '14px',
            borderRadius: '50%',
            background: '#fff',
            position: 'absolute',
            top: '3px',
            left: coverFee ? '19px' : '3px',
            transition: 'left 0.3s ease',
            boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
          }}
        />
      </div>
      <div style={{ flex: 1 }}>
        <div
          style={{
            fontSize: '0.75rem',
            fontWeight: 'bold',
            color: coverFee ? '#27AE60' : '#888',
          }}
        >
          {copy.label}
        </div>
        <div style={{ fontSize: '0.6rem', color: '#666', marginTop: '2px' }}>{copy.detail}</div>
      </div>
    </div>
  );
};

export default CoverFeeToggle;
