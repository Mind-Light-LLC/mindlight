import { Clock3, Cpu, Lock } from 'lucide-react';

import type { GovernanceSnapshot } from '../hooks/useGovernancePanel';
import { formatRoleLabel } from '../../governanceUtils';
import { panelStyle, pillStyle, surfaceStyle } from '../governancePanel.styles';
import { SETTINGS_THEME as T } from '../../../../shell';

export interface GovernanceInsightsGridProps {
  snapshot: GovernanceSnapshot;
  canEdit: boolean;
  isSignalsLoading: boolean;
}

export const GovernanceInsightsGrid = ({
  snapshot,
  canEdit,
  isSignalsLoading,
}: GovernanceInsightsGridProps) => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
      gap: '1rem',
    }}
  >
    <div style={panelStyle}>
      <div>
        <h4
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            margin: 0,
            fontSize: '1rem',
            fontWeight: 800,
            color: T.ink,
          }}
        >
          <Cpu size={18} color="#2563EB" /> Assistant Demand
        </h4>
        <p style={{ margin: '0.45rem 0 0', fontSize: '0.78rem', color: T.muted, lineHeight: 1.6 }}>
          Which assistants are seeing the most usage lately.
        </p>
      </div>

      {isSignalsLoading ? (
        <div style={{ fontSize: '0.82rem', color: T.muted }}>
          Loading live assistant activity...
        </div>
      ) : snapshot.activity.topAssistants.length === 0 ? (
        <div style={{ fontSize: '0.82rem', color: T.muted }}>No recent Phil activity yet.</div>
      ) : (
        snapshot.activity.topAssistants.map((item) => (
          <div
            key={item.assistantKey}
            style={{
              ...surfaceStyle,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.95rem 1rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 800, color: T.ink }}>
                {formatRoleLabel(item.assistantKey)}
              </div>
              <div style={{ fontSize: '0.72rem', color: T.muted, marginTop: '0.25rem' }}>
                Recent demand signal from Phil run logs
              </div>
            </div>
            <div style={pillStyle('rgba(37,99,235,0.12)', 'var(--ml-color-info, #2980b9)')}>
              {item.count} runs
            </div>
          </div>
        ))
      )}
    </div>

    <div style={panelStyle}>
      <div>
        <h4
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            margin: 0,
            fontSize: '1rem',
            fontWeight: 800,
            color: T.ink,
          }}
        >
          <Clock3 size={18} color="#7C3AED" /> Queue Health
        </h4>
        <p style={{ margin: '0.45rem 0 0', fontSize: '0.78rem', color: T.muted, lineHeight: 1.6 }}>
          The operational queue tells you where human review is still needed.
        </p>
      </div>

      {[
        {
          label: 'Pending approval',
          value: snapshot.queue.pendingCount,
          tone: [T.goldSoft, T.gold] as const,
        },
        {
          label: 'Executing',
          value: snapshot.queue.executingCount,
          tone: ['rgba(37,99,235,0.12)', 'var(--ml-color-info, #2980b9)'] as const,
        },
        {
          label: 'Rejected',
          value: snapshot.queue.rejectedCount,
          tone: ['rgba(239,68,68,0.12)', 'var(--ml-color-danger, #c0392b)'] as const,
        },
      ].map((item) => (
        <div
          key={item.label}
          style={{
            ...surfaceStyle,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.95rem 1rem',
          }}
        >
          <span style={{ fontSize: '0.84rem', fontWeight: 700, color: T.ink }}>{item.label}</span>
          <div style={pillStyle(item.tone[0], item.tone[1])}>{item.value}</div>
        </div>
      ))}
    </div>

    <div style={panelStyle}>
      <div>
        <h4
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            margin: 0,
            fontSize: '1rem',
            fontWeight: 800,
            color: T.ink,
          }}
        >
          <Lock size={18} color="#0F766E" /> What governs Phil
        </h4>
        <p style={{ margin: '0.45rem 0 0', fontSize: '0.78rem', color: T.muted, lineHeight: 1.6 }}>
          The enforced controls, and where they live. This panel reads; it does not set.
        </p>
      </div>

      <div style={surfaceStyle}>
        <div style={{ fontSize: '0.72rem', color: T.muted, lineHeight: 1.6 }}>
          <strong>Every write is a proposal.</strong> Phil stages changes into the approval queue
          above; a signed-in team member approves or rejects each one. Nothing auto-executes.
        </div>
      </div>
      <div style={surfaceStyle}>
        <div style={{ fontSize: '0.72rem', color: T.muted, lineHeight: 1.6 }}>
          <strong>Autonomy level</strong> is set in Settings, then Team. At the default,
          &quot;ask&quot;, Phil is offered no write tools at all.
        </div>
      </div>
      <div style={surfaceStyle}>
        <div style={{ fontSize: '0.72rem', color: T.muted, lineHeight: 1.6 }}>
          {canEdit
            ? 'Quality review of Phil conversations can be switched off for the whole organization in Settings, then Team.'
            : 'Only admins can change the autonomy level or the quality review setting.'}
        </div>
      </div>
    </div>
  </div>
);
