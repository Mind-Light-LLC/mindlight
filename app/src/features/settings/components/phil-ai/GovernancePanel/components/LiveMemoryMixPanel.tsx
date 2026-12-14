import { Layers3 } from 'lucide-react';

import type { GovernanceSnapshot } from '../hooks/useGovernancePanel';
import { formatCompactNumber } from '../governancePanel.formatters';
import { panelStyle, pillStyle, surfaceStyle } from '../governancePanel.styles';
import { SETTINGS_THEME as T } from '../../../../shell';

export interface LiveMemoryMixPanelProps {
  snapshot: GovernanceSnapshot;
}

export const LiveMemoryMixPanel = ({ snapshot }: LiveMemoryMixPanelProps) => (
  <div style={panelStyle}>
    <div>
      <h4
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.65rem',
          margin: 0,
          fontSize: '1.05rem',
          fontWeight: 800,
          color: T.ink,
        }}
      >
        <Layers3 size={18} color="#5B6578" /> Live Memory Mix
      </h4>
      <p style={{ margin: '0.45rem 0 0', fontSize: '0.8rem', color: T.muted, lineHeight: 1.6 }}>
        These counts are pulled from Phil memory for this nonprofit, so admins can see how policy
        choices line up with what the system is actually storing today.
      </p>
    </div>

    <div style={{ display: 'grid', gap: '0.75rem' }}>
      {[
        {
          label: 'Team-visible memory',
          value: snapshot.memory.teamCount,
          detail: 'Shared operating context',
          color: ['rgba(37,99,235,0.12)', 'var(--ml-color-info, #2980b9)'] as const,
        },
        {
          label: 'Admin-only memory',
          value: snapshot.memory.adminCount,
          detail: 'Sensitive governance context',
          color: ['rgba(124,58,237,0.12)', '#6D28D9'] as const,
        },
        {
          label: 'Private memory',
          value: snapshot.memory.privateCount,
          detail: 'Kept out of the shared workspace',
          color: ['rgba(15,118,110,0.12)', '#0F766E'] as const,
        },
        {
          label: 'Candidates awaiting review',
          value: snapshot.memory.candidateCount,
          detail: 'Needs a durable-memory decision',
          color: [T.goldSoft, T.gold] as const,
        },
      ].map((item) => (
        <div
          key={item.label}
          style={{
            ...surfaceStyle,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            padding: '1rem 1.1rem',
          }}
        >
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: T.ink }}>{item.label}</div>
            <div style={{ fontSize: '0.72rem', color: T.muted, marginTop: '0.25rem' }}>
              {item.detail}
            </div>
          </div>
          <div style={pillStyle(item.color[0], item.color[1])}>
            {formatCompactNumber(item.value)}
          </div>
        </div>
      ))}
    </div>
  </div>
);
