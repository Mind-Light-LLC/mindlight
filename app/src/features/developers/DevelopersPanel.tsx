import React, { useState } from 'react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { isDashboardLeadershipRole } from '@lib/nonprofitTeamRoles';
import { DevelopersAccessHeader } from './DevelopersAccessHeader';
import { DevelopersKeysTab } from './DevelopersKeysTab';
import { DevelopersLogsTab } from './DevelopersLogsTab';
import { DevelopersUsageTab } from './DevelopersUsageTab';
import { DEV_THEME } from './developersStyles';

type TabId = 'keys' | 'usage' | 'logs';

const TABS: { id: TabId; label: string }[] = [
  { id: 'keys', label: 'Keys' },
  { id: 'usage', label: 'Usage' },
  { id: 'logs', label: 'Logs' },
];

export type DevelopersPanelProps = { nonprofitId: string };

/**
 * The developer portal inside Settings: REST API keys, 14-day usage and the
 * request log. Everyone in Settings can read it; only leadership roles manage keys
 * (phil-ops enforces the same rule server-side).
 */
export function DevelopersPanel({ nonprofitId }: DevelopersPanelProps) {
  const workspace = useWorkspace();
  const canManage =
    workspace.dashboardNonprofitId === nonprofitId &&
    typeof workspace.userRole === 'string' &&
    isDashboardLeadershipRole(workspace.userRole);
  const [tab, setTab] = useState<TabId>('keys');

  return (
    <div style={{ display: 'grid', gap: '0.9rem', fontFamily: DEV_THEME.font }}>
      <DevelopersAccessHeader nonprofitId={nonprofitId} />
      <div
        role="tablist"
        aria-label="Developer tools"
        style={{ display: 'flex', gap: '0.25rem', borderBottom: `1px solid ${DEV_THEME.border}` }}
      >
        {TABS.map((t) => {
          const selected = t.id === tab;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`developers-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`developers-panel-${t.id}`}
              onClick={() => setTab(t.id)}
              style={{
                padding: '0.45rem 0.8rem',
                border: 'none',
                borderBottom: `2px solid ${selected ? DEV_THEME.accent : 'transparent'}`,
                background: 'none',
                color: selected ? DEV_THEME.ink : DEV_THEME.muted,
                fontWeight: 700,
                fontSize: '0.78rem',
                fontFamily: DEV_THEME.font,
                cursor: 'pointer',
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`developers-panel-${tab}`} aria-labelledby={`developers-tab-${tab}`}>
        {tab === 'keys' && <DevelopersKeysTab nonprofitId={nonprofitId} canManage={canManage} />}
        {tab === 'usage' && <DevelopersUsageTab nonprofitId={nonprofitId} />}
        {tab === 'logs' && <DevelopersLogsTab nonprofitId={nonprofitId} />}
      </div>
    </div>
  );
}
