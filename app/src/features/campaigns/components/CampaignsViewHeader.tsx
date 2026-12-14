import React from 'react';
import { Rocket, Plus } from 'lucide-react';
import { accentGlass } from '@styles/accentGlass';

export interface CampaignsViewHeaderProps {
  isDemoMode: boolean;
  isUnlimited: boolean;
  isFree: boolean;
  activeCampaignsCount: number;
  maxCount: number;
  isAtLimit: boolean;
  canCreateCampaigns: boolean;
  onNewCampaign: () => void;
  onUpgradeCampaignLimit: () => void;
  activeTab?: string;
  organizationName?: string | null;
}

const SUBTITLES: Record<string, string> = {
  overview: 'One appeal at a time: the goal, the story, the ask, and what is coming in.',
  'case-builder':
    'The 1-page story behind the appeal: the need, the ask, what a gift does, and who is asking.',
  'quiet-phase': 'The commitments you line up privately before the appeal goes to the full list.',
  timeline:
    'Six months on one line so your appeal, grant reports, and events do not land on the same week.',
};

export const CampaignsViewHeader = ({
  isDemoMode,
  isUnlimited,
  isFree,
  activeCampaignsCount,
  maxCount,
  isAtLimit,
  canCreateCampaigns,
  onNewCampaign,
  onUpgradeCampaignLimit,
  activeTab = 'overview',
  organizationName,
}: CampaignsViewHeaderProps) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
      <h2
        style={{
          fontFamily: '"Fraunces", Georgia, serif',
          fontSize: '1.8rem',
          fontWeight: '500',
          color: 'var(--ml-color-text-primary)',
          letterSpacing: '-0.02em',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          margin: 0,
        }}
      >
        <Rocket size={24} color="#2563EB" />
        Campaigns
      </h2>
      <p style={{ fontSize: '0.82rem', color: 'var(--ml-color-text-muted)', margin: 0 }}>
        {SUBTITLES[activeTab] || SUBTITLES.overview}
      </p>
      <p
        style={{
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: '0.72rem',
          color: 'var(--ml-color-text-muted)',
          margin: 0,
        }}
      >
        {organizationName?.trim() || 'Organization name not set'} ·{' '}
        {!isDemoMode && !isUnlimited
          ? `${activeCampaignsCount} of ${maxCount} active campaigns${isFree ? ' on the Free plan' : ''}`
          : `${activeCampaignsCount} active ${activeCampaignsCount === 1 ? 'campaign' : 'campaigns'}`}
      </p>
    </div>
    {!isDemoMode &&
      (isAtLimit ? (
        <button
          onClick={onUpgradeCampaignLimit}
          style={{
            padding: '0.5rem 1rem',
            background: 'rgba(37, 99, 235, 0.1)',
            border: '1px solid #2563EB',
            borderRadius: '8px',
            color: '#2563EB',
            fontSize: '0.75rem',
            fontWeight: '700',
            cursor: 'pointer',
          }}
        >
          UPGRADE FOR UNLIMITED CAMPAIGNS
        </button>
      ) : (
        <button
          onClick={onNewCampaign}
          disabled={!canCreateCampaigns}
          style={{
            padding: '0.6rem 1.25rem',
            ...accentGlass('#2563EB'),
            border: 'none',
            borderRadius: '10px',
            color: '#fff',
            fontSize: '0.85rem',
            fontWeight: '700',
            cursor: canCreateCampaigns ? 'pointer' : 'not-allowed',
            opacity: canCreateCampaigns ? 1 : 0.6,
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <Plus size={16} />
          New campaign
        </button>
      ))}
  </div>
);
