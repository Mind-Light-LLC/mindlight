import React from 'react';
import { TrendingUp } from 'lucide-react';

import { FONT } from './constants';

// ── Live Impact Dashboard ───────────────────────────────────────────────
export const ImpactDashboard = ({
  totalHours,
  activeRate,
  totalImpact,
  totalVolunteers,
  avgPerVolunteer,
  method,
  stateCode,
}) => (
  <div>
    <div
      style={{
        fontSize: '0.8rem',
        fontWeight: '800',
        color: 'var(--ml-color-text-primary, #1a1a1a)',
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
        marginBottom: '1rem',
        fontFamily: FONT,
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
      }}
    >
      <TrendingUp size={14} color="var(--ml-accent-volunteers, #7c3aed)" />
      Live Impact Calculation
    </div>
    <div
      style={{
        background:
          'linear-gradient(135deg, var(--ml-glass-surface-bg, #1a1a1a) 0%, var(--ml-color-text-primary, #2a2a2a) 100%)',
        borderRadius: '20px',
        padding: '2rem',
        color: '#fff',
        fontFamily: FONT,
      }}
    >
      {/* The formula */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1.5rem',
          flexWrap: 'wrap',
          marginBottom: '2rem',
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: '900', color: '#fff' }}>
            {totalHours.toLocaleString()}
          </div>
          <div
            style={{
              fontSize: '0.7rem',
              color: 'rgba(255,255,255,0.5)',
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}
          >
            Total Hours
          </div>
        </div>
        <div style={{ fontSize: '1.8rem', fontWeight: '200', color: 'rgba(255,255,255,0.3)' }}>
          ×
        </div>
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: '2rem',
              fontWeight: '900',
              color: 'var(--ml-accent-volunteers, #7c3aed)',
            }}
          >
            ${activeRate.toFixed(2)}
          </div>
          <div
            style={{
              fontSize: '0.7rem',
              color: 'rgba(255,255,255,0.5)',
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}
          >
            Per Hour
          </div>
        </div>
        <div style={{ fontSize: '1.8rem', fontWeight: '200', color: 'rgba(255,255,255,0.3)' }}>
          =
        </div>
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: '2.5rem',
              fontWeight: '900',
              background:
                'linear-gradient(135deg, var(--ml-accent-volunteers, #7c3aed), var(--ml-accent-volunteers-highlight, #a78bfa))',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            $
            {totalImpact.toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </div>
          <div
            style={{
              fontSize: '0.7rem',
              color: 'rgba(255,255,255,0.5)',
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}
          >
            Total Economic Impact
          </div>
        </div>
      </div>

      {/* Bottom stats */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: '1rem',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          paddingTop: '1.5rem',
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '1.2rem', fontWeight: '800', color: '#fff' }}>
            {totalVolunteers}
          </div>
          <div
            style={{
              fontSize: '0.65rem',
              color: 'rgba(255,255,255,0.4)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Active Volunteers
          </div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: '1.2rem',
              fontWeight: '800',
              color: 'var(--ml-accent-volunteers, #7c3aed)',
            }}
          >
            ${avgPerVolunteer.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </div>
          <div
            style={{
              fontSize: '0.65rem',
              color: 'rgba(255,255,255,0.4)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Avg. Impact / Volunteer
          </div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: '1.2rem',
              fontWeight: '800',
              color: 'var(--ml-color-success, #10b981)',
            }}
          >
            {totalVolunteers > 0 ? (totalHours / totalVolunteers).toFixed(1) : '0'}h
          </div>
          <div
            style={{
              fontSize: '0.65rem',
              color: 'rgba(255,255,255,0.4)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Avg. Hours / Volunteer
          </div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '1.2rem', fontWeight: '800', color: '#3b82f6' }}>
            {method === 'national' ? 'National' : method === 'state' ? stateCode : 'Custom'}
          </div>
          <div
            style={{
              fontSize: '0.65rem',
              color: 'rgba(255,255,255,0.4)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Rate Method
          </div>
        </div>
      </div>
    </div>
  </div>
);
