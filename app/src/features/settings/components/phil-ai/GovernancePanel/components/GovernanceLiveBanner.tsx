import { AlertTriangle, BarChart3, RefreshCw } from 'lucide-react';
import { SETTINGS_THEME as T } from '../../../../shell/settingsTheme';

import { surfaceStyle } from '../governancePanel.styles';

export interface GovernanceLiveBannerProps {
  error: string | null;
  isRefreshing: boolean;
  refreshOrganization: (() => void | Promise<unknown>) | undefined;
  onRefresh: () => Promise<void>;
}

export const GovernanceLiveBanner = ({
  error,
  isRefreshing,
  refreshOrganization,
  onRefresh,
}: GovernanceLiveBannerProps) => (
  <div
    style={{
      ...surfaceStyle,
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: '1rem',
      flexWrap: 'wrap',
      background: error ? 'rgba(239,68,68,0.06)' : 'rgba(59,130,246,0.05)',
      borderColor: error ? 'rgba(239,68,68,0.15)' : 'rgba(59,130,246,0.12)',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.9rem', flex: 1 }}>
      {error ? (
        <AlertTriangle size={20} color="#DC2626" style={{ marginTop: '0.1rem' }} />
      ) : (
        <BarChart3 size={20} color={T.gold} style={{ marginTop: '0.1rem' }} />
      )}
      <div>
        <div
          style={{
            fontSize: '0.92rem',
            fontWeight: 800,
            color: T.ink,
            marginBottom: '0.2rem',
          }}
        >
          {error
            ? 'Live Phil signals need another refresh'
            : 'Live usage is real today. Staff allocation is the first governance layer.'}
        </div>
        <div style={{ fontSize: '0.78rem', color: T.muted, lineHeight: 1.6 }}>
          {error
            ? 'The governance panel is still available, but memory and activity counts may be stale until the next refresh succeeds.'
            : 'Use this panel to set memory defaults, watch who is using Phil, and start modeling which staff should receive more AI capacity.'}
        </div>
      </div>
    </div>

    <button
      type="button"
      onClick={async () => {
        await Promise.allSettled([refreshOrganization?.(), onRefresh()]);
      }}
      style={{
        borderRadius: '12px',
        border: '1px solid rgba(0,0,0,0.08)',
        background: T.card,
        color: T.ink,
        fontWeight: 700,
        fontSize: '0.78rem',
        padding: '0.75rem 1rem',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
      }}
    >
      <RefreshCw
        size={14}
        style={{ animation: isRefreshing ? 'spin 1s linear infinite' : 'none' }}
      />
      {isRefreshing ? 'Refreshing…' : 'Refresh live data'}
    </button>
  </div>
);
