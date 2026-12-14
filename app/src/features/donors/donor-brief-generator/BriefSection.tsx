import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { DONORS_ACCENT } from '../donorsAccent';
import { DONOR_WORKSPACE_TOKENS } from '../donorWorkspaceTokens';

interface BriefSectionProps {
  title: string;
  icon: LucideIcon;
  color?: string;
  children?: React.ReactNode;
}

// ─── BRIEF SECTION COMPONENT ──────────────────────────────────────────
export const BriefSection = ({
  title,
  icon: Icon,
  color = DONORS_ACCENT,
  children,
}: BriefSectionProps) => (
  <div
    style={{
      padding: '1.25rem',
      background: 'var(--ml-color-surface-card, #fff)',
      borderRadius: '16px',
      border: `1px solid ${DONOR_WORKSPACE_TOKENS.borderSubtle}`,
    }}
  >
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        marginBottom: '1rem',
        paddingBottom: '0.75rem',
        borderBottom: `1px solid ${DONOR_WORKSPACE_TOKENS.borderSubtle}`,
      }}
    >
      <div
        style={{
          width: '28px',
          height: '28px',
          borderRadius: '8px',
          background: `${color}10`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={14} color={color} />
      </div>
      <span
        style={{
          fontSize: '0.8rem',
          fontWeight: '800',
          color: DONOR_WORKSPACE_TOKENS.ink,
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
        }}
      >
        {title}
      </span>
    </div>
    {children}
  </div>
);

interface TalkingPointProps {
  text: React.ReactNode;
  type?: string;
}

// ─── TALKING POINT COMPONENT ──────────────────────────────────────────
export const TalkingPoint = ({ text, type = 'neutral' }: TalkingPointProps) => {
  const configs = {
    positive: {
      bg: 'rgba(34,197,94,0.05)',
      border: 'rgba(34,197,94,0.15)',
      dot: DONOR_WORKSPACE_TOKENS.success,
    },
    caution: { bg: 'rgba(245,158,11,0.05)', border: 'rgba(245,158,11,0.15)', dot: '#f59e0b' },
    neutral: {
      bg: DONOR_WORKSPACE_TOKENS.inkWash,
      border: DONOR_WORKSPACE_TOKENS.borderSubtle,
      dot: DONOR_WORKSPACE_TOKENS.muted,
    },
    action: { bg: 'rgba(219,39,119,0.05)', border: 'rgba(219,39,119,0.15)', dot: DONORS_ACCENT },
  };
  const c = configs[type] || configs.neutral;

  return (
    <div
      style={{
        padding: '0.6rem 0.8rem',
        background: c.bg,
        border: `1px solid ${c.border}`,
        borderRadius: '10px',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.5rem',
      }}
    >
      <div
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          background: c.dot,
          marginTop: '0.3rem',
          flexShrink: 0,
        }}
      />
      <span style={{ fontSize: '0.8rem', color: DONOR_WORKSPACE_TOKENS.ink, lineHeight: '1.5' }}>
        {text}
      </span>
    </div>
  );
};
