import React from 'react';

import { FONT, STATE_RATES } from './constants';

// ── State selector (shown when 'state' method) ──────────────────────────
export const StateRatePicker = ({ stateCode, setStateCode }) => (
  <div
    style={{
      background: 'var(--ml-glass-surface-bg, #fff)',
      borderRadius: '14px',
      border: '1px solid rgba(59,130,246,0.15)',
      padding: '1.5rem',
      fontFamily: FONT,
    }}
  >
    <div
      style={{
        fontSize: '0.8rem',
        fontWeight: '800',
        color: 'var(--ml-color-text-primary, #1a1a1a)',
        marginBottom: '1rem',
      }}
    >
      Select Your State
    </div>
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
        gap: '0.5rem',
        maxHeight: '280px',
        overflowY: 'auto',
        padding: '0.25rem',
      }}
    >
      {Object.entries(STATE_RATES).map(([code, info]) => (
        <button
          key={code}
          onClick={() => setStateCode(code)}
          style={{
            padding: '0.6rem 0.8rem',
            borderRadius: '10px',
            border: stateCode === code ? '2px solid #3b82f6' : '1px solid rgba(0,0,0,0.06)',
            background:
              stateCode === code ? 'rgba(59,130,246,0.06)' : 'var(--ml-glass-surface-bg, #fff)',
            cursor: 'pointer',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontFamily: FONT,
            fontSize: '0.8rem',
            transition: 'all 0.15s ease',
          }}
        >
          <span
            style={{
              fontWeight: stateCode === code ? '700' : '500',
              color: stateCode === code ? '#3b82f6' : 'var(--ml-color-text-muted, #555)',
            }}
          >
            {code}
          </span>
          <span
            style={{
              fontWeight: '700',
              color: stateCode === code ? '#3b82f6' : '#999',
              fontSize: '0.75rem',
            }}
          >
            ${info.rate}
          </span>
        </button>
      ))}
    </div>
  </div>
);

// ── Custom rate input (shown when 'custom' method) ──────────────────────
export const CustomRatePicker = ({ customRate, setCustomRate }) => (
  <div
    style={{
      background: 'var(--ml-glass-surface-bg, #fff)',
      borderRadius: '14px',
      border: '1px solid rgba(16,185,129,0.15)',
      padding: '1.5rem',
      fontFamily: FONT,
    }}
  >
    <div
      style={{
        fontSize: '0.8rem',
        fontWeight: '800',
        color: 'var(--ml-color-text-primary, #1a1a1a)',
        marginBottom: '1rem',
      }}
    >
      Set Custom Hourly Rate
    </div>
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          background: 'rgba(0,0,0,0.02)',
          border: '1px solid rgba(0,0,0,0.08)',
          borderRadius: '12px',
          padding: '0.75rem 1rem',
        }}
      >
        <span
          style={{
            fontSize: '1.2rem',
            fontWeight: '800',
            color: 'var(--ml-color-success, #10b981)',
          }}
        >
          $
        </span>
        <input
          type="number"
          value={customRate}
          onChange={(e) => setCustomRate(e.target.value)}
          step="0.01"
          min="0"
          style={{
            border: 'none',
            outline: 'none',
            background: 'transparent',
            fontSize: '1.2rem',
            fontWeight: '800',
            fontFamily: FONT,
            width: '100px',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
          }}
        />
        <span style={{ fontSize: '0.85rem', color: '#888', fontWeight: '600' }}>/hr</span>
      </div>
      <span style={{ fontSize: '0.8rem', color: '#888', fontStyle: 'italic' }}>
        Enter the rate that best reflects your volunteers&apos; skill level and local market
      </span>
    </div>
  </div>
);
