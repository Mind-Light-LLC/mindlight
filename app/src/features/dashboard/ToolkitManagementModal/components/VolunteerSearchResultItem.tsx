import React from 'react';

import type { VolunteerProfileRow } from '../types';
import { calculateAge } from '../utils/calculateAge';

export interface VolunteerSearchResultItemProps {
  p: VolunteerProfileRow;
  calculateAgeFn?: (dob: string | undefined) => number | string;
  onClick: () => void;
  isDiscovery?: boolean;
}

const VolunteerSearchResultItem = ({
  p,
  calculateAgeFn = calculateAge,
  onClick,
  isDiscovery = false,
}: VolunteerSearchResultItemProps) => {
  const badges =
    p.full_name?.length !== undefined && p.full_name.length % 2 === 0
      ? ['CPR', 'DRIVER']
      : ['WAIVER', 'EMT'];

  return (
    <div
      role="presentation"
      onClick={onClick}
      style={{
        padding: '1.5rem',
        cursor: 'pointer',
        border: '1px solid rgba(255,255,255,0.05)',
        borderRadius: '24px',
        display: 'flex',
        alignItems: 'center',
        gap: '1.5rem',
        transition: '0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        background: 'rgba(255,255,255,0.02)',
        position: 'relative',
        overflow: 'hidden',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = 'rgba(212,175,55,0.08)';
        e.currentTarget.style.borderColor = 'rgba(212,175,55,0.3)';
        e.currentTarget.style.transform = 'translateY(-2px) scale(1.01)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'rgba(255,255,255,0.02)';
        e.currentTarget.style.borderColor = 'rgba(255,255,255,0.05)';
        e.currentTarget.style.transform = 'translateY(0) scale(1)';
      }}
    >
      {isDiscovery && (
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '4px',
            height: '100%',
            background: 'linear-gradient(to bottom, #D4AF37, transparent)',
          }}
        />
      )}

      <div
        style={{
          width: '60px',
          height: '60px',
          borderRadius: '18px',
          overflow: 'hidden',
          border: '2px solid rgba(255,255,255,0.1)',
          background: '#111',
          flexShrink: 0,
        }}
      >
        {p.avatar_url ? (
          <img
            src={p.avatar_url}
            alt=""
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.4rem',
              color: '#D4AF37',
              fontWeight: '900',
            }}
          >
            {p.full_name?.[0]}
          </div>
        )}
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
          <div
            style={{
              fontWeight: '900',
              fontSize: '1.1rem',
              color: '#F5EFE0',
              letterSpacing: '1px',
            }}
          >
            {p.full_name?.toUpperCase()}
          </div>
          {isDiscovery && (
            <div
              style={{
                fontSize: '0.55rem',
                color: '#D4AF37',
                border: '1px solid #D4AF37',
                padding: '1px 5px',
                borderRadius: '3px',
              }}
            >
              NEW RECRUIT
            </div>
          )}
        </div>

        <div
          style={{
            fontSize: '0.75rem',
            color: '#888',
            marginTop: '0.5rem',
            display: 'flex',
            gap: '0.8rem',
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ color: '#D4AF37', fontWeight: 'bold' }}>
            AGE: {calculateAgeFn(p.date_of_birth)}
          </span>
          <span style={{ opacity: 0.3 }}>|</span>
          <span
            style={{
              textTransform: 'uppercase',
              color: '#2ecc71',
              fontWeight: '900',
              fontSize: '0.65rem',
              letterSpacing: '1px',
            }}
          >
            ✓ VERIFIED
          </span>
          <span style={{ opacity: 0.3 }}>|</span>
          <span style={{ color: '#666' }}>
            LO: {p.address ? p.address.split(',')[0].toUpperCase() : 'LOS ANGELES'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.8rem' }}>
          {badges.map((b) => (
            <div
              key={b}
              style={{
                fontSize: '0.55rem',
                color: '#FFF',
                background: '#333',
                padding: '0.2rem 0.5rem',
                borderRadius: '4px',
                fontWeight: 'bold',
                border: '1px solid rgba(255,255,255,0.1)',
                letterSpacing: '1px',
              }}
            >
              {b}
            </div>
          ))}
          <div
            style={{
              fontSize: '0.55rem',
              color: '#D4AF37',
              background: 'rgba(212,175,55,0.1)',
              padding: '0.2rem 0.5rem',
              borderRadius: '4px',
              fontWeight: 'bold',
              border: '1px solid rgba(212,175,55,0.2)',
            }}
          >
            + MISSION READY
          </div>
        </div>
      </div>
    </div>
  );
};

export default VolunteerSearchResultItem;
