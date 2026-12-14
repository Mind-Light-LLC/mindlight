import React from 'react';
import { typography } from '@styles/tokens';
import { DONORS_ACCENT, DONORS_ACCENT_SOFT_BG, DONORS_ACCENT_SOFT_BORDER } from '../donorsAccent';
import { DONOR_WORKSPACE_TOKENS } from '../donorWorkspaceTokens';
import { TierIcon } from '../tierIcon';

interface BriefStatsProps {
  briefData;
}

export const BriefStats = ({ briefData }: BriefStatsProps) => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
      gap: '1rem',
    }}
  >
    {[
      {
        label: 'Total Given',
        value: `$${briefData.donor.totalGiven.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
        color: DONOR_WORKSPACE_TOKENS.success,
      },
      {
        label: 'Avg Gift',
        value: `$${briefData.donor.avgGift.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
        color: 'var(--ml-color-text-primary, #1a1a1a)',
      },
      {
        label: 'Giving Summary',
        value: `${briefData.affinity.score}/100`,
        sublabel: briefData.affinity.tierConfig?.label,
        icon: briefData.affinity.tierConfig?.icon,
        color: briefData.affinity.tierConfig?.color,
      },
      {
        label: 'Engagement',
        value: briefData.affinity.riskConfig?.label,
        icon: briefData.affinity.riskConfig?.icon,
        color: briefData.affinity.riskConfig?.color,
      },
      // The fifth tile here was "Suggested Ask", a bare figure with nothing
      // beside it to say what produced it. It now renders as its own line with
      // its basis underneath (SuggestedAsk.tsx), which also brings this row back
      // to the four-tile ceiling.
    ].map((stat) => (
      <div
        key={stat.label}
        style={{
          background: 'var(--ml-color-surface-card, #fff)',
          borderRadius: '14px',
          padding: '1rem',
          border: `1px solid ${DONOR_WORKSPACE_TOKENS.borderSubtle}`,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontSize: '0.6rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-muted, #888)',
            textTransform: 'uppercase',
            marginBottom: '0.3rem',
          }}
        >
          {stat.label}
        </div>
        <div
          style={{
            fontSize: '1.1rem',
            fontWeight: typography.extrabold,
            color: stat.color,
            letterSpacing: '-0.5px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.35rem',
          }}
        >
          {stat.icon && <TierIcon name={stat.icon} size={15} color={stat.color} />}
          {stat.value}
        </div>
        {stat.sublabel && (
          <div
            style={{ fontSize: '0.6rem', color: DONOR_WORKSPACE_TOKENS.faint, marginTop: '0.1rem' }}
          >
            {stat.sublabel}
          </div>
        )}
      </div>
    ))}
  </div>
);

interface WealthIndicatorProps {
  briefData;
}

export const WealthIndicator = ({ briefData }: WealthIndicatorProps) => (
  <div
    style={{
      background: DONORS_ACCENT_SOFT_BG,
      borderRadius: '16px',
      padding: '1.25rem 1.5rem',
      border: `1px solid ${DONORS_ACCENT_SOFT_BORDER}`,
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
    }}
  >
    <div style={{ maxWidth: '68%' }}>
      <div
        style={{
          fontSize: '0.65rem',
          fontWeight: '700',
          color: 'var(--ml-color-text-muted, #888)',
          textTransform: 'uppercase',
        }}
      >
        Giving-Based Indicator
      </div>
      <div
        style={{
          fontSize: '1.3rem',
          fontWeight: typography.extrabold,
          color: DONORS_ACCENT,
          marginTop: '0.2rem',
        }}
      >
        ${briefData.affinity.wealth.estimatedCapacity.toLocaleString()}
      </div>
      <div style={{ fontSize: '0.7rem', color: DONOR_WORKSPACE_TOKENS.faint, marginTop: '0.1rem' }}>
        {briefData.affinity.wealth.label} • {briefData.affinity.wealth.confidenceNote}
      </div>
    </div>
    <div
      style={{
        padding: '0.5rem 1rem',
        background: `${briefData.affinity.tierConfig?.color || DONORS_ACCENT}10`,
        borderRadius: '10px',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          fontSize: '0.6rem',
          fontWeight: '700',
          color: 'var(--ml-color-text-muted, #888)',
          textTransform: 'uppercase',
        }}
      >
        Giving Trend
      </div>
      <div
        style={{
          fontSize: '0.9rem',
          fontWeight: '800',
          color:
            briefData.velocity?.trend === 'up'
              ? DONOR_WORKSPACE_TOKENS.success
              : briefData.velocity?.trend === 'down'
                ? DONOR_WORKSPACE_TOKENS.danger
                : DONOR_WORKSPACE_TOKENS.muted,
        }}
      >
        {briefData.velocity?.label || 'N/A'}
      </div>
    </div>
  </div>
);
