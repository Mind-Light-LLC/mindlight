import { motion } from 'framer-motion';
import { Rocket, Plus } from 'lucide-react';
import { CampaignCard } from './CampaignCard';
import { OverviewStoryCard } from './campaignOverviewStory';
import { accentGlass } from '@styles/accentGlass';

type OverviewCampaign = Record<string, unknown> & {
  id: string | number;
  name?: string;
  description?: string | null;
  goal?: number | null;
  raised?: number | null;
  status?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  donorCount?: number | null;
  donor_count?: number | null;
  program_name?: string;
  linked_program_id?: string | null;
  program_id?: string | null;
  public_giving_enabled?: boolean | null;
  giving_layout_variant?: string | null;
  document_content?: { word_count?: number | null; html?: string | null } | null;
};

export interface CampaignsOverviewSectionProps {
  campaigns: OverviewCampaign[];
  loading?: boolean;
  error?: string | null;
  userPermissions?: {
    canCreateCampaigns: boolean;
    canEditCampaigns: boolean;
    canArchiveCampaigns: boolean;
    canDeleteCampaigns: boolean;
  };
  onEditCampaign?: (c: OverviewCampaign) => void;
  onViewGrants?: (c: OverviewCampaign) => void;
  onArchive?: (c: OverviewCampaign) => void;
  onDelete?: (c: OverviewCampaign) => void;
  onOpenDocument?: (c: OverviewCampaign) => void;
  onCreateCampaign?: () => void;
  onOpenTab?: (tab: 'overview' | 'case-builder' | 'quiet-phase' | 'timeline') => void;
}

export const CampaignsOverviewSection = ({
  campaigns,
  loading = false,
  error = null,
  userPermissions = {
    canCreateCampaigns: true,
    canEditCampaigns: true,
    canArchiveCampaigns: true,
    canDeleteCampaigns: true,
  },
  onEditCampaign = () => {},
  onViewGrants = () => {},
  onArchive = () => {},
  onDelete = () => {},
  onOpenDocument = () => {},
  onCreateCampaign = () => {},
  onOpenTab,
}: CampaignsOverviewSectionProps) => (
  <>
    {error ? (
      <div role="alert" style={{ textAlign: 'center', padding: '4rem', color: '#888' }}>
        Campaigns could not be loaded. Please try again.
      </div>
    ) : loading ? (
      <div style={{ textAlign: 'center', padding: '4rem', color: '#888' }}>
        Loading campaigns...
      </div>
    ) : campaigns.length === 0 ? (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        style={{
          padding: '4rem 2rem',
          background: 'rgba(0,0,0,0.02)',
          border: '2px dashed rgba(0,0,0,0.1)',
          borderRadius: '24px',
          textAlign: 'center',
        }}
      >
        <Rocket size={48} color="#ccc" style={{ marginBottom: '1rem' }} />
        <h3
          style={{
            fontSize: '1.2rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-muted, #666)',
            marginBottom: '0.5rem',
          }}
        >
          No Campaigns Yet
        </h3>
        <p style={{ fontSize: '0.9rem', color: '#888', marginBottom: '1.5rem' }}>
          Create your first campaign to start tracking fundraising goals
        </p>
        <button
          onClick={onCreateCampaign}
          disabled={!userPermissions.canCreateCampaigns}
          style={{
            padding: '0.75rem 1.5rem',
            ...accentGlass('#2563EB'),
            border: 'none',
            borderRadius: '10px',
            color: 'var(--ml-color-text-primary, #000)',
            fontSize: '0.9rem',
            fontWeight: '700',
            cursor: userPermissions.canCreateCampaigns ? 'pointer' : 'not-allowed',
            opacity: userPermissions.canCreateCampaigns ? 1 : 0.6,
          }}
        >
          <Plus
            size={16}
            style={{
              display: 'inline',
              verticalAlign: 'middle',
              marginRight: '0.5rem',
            }}
          />
          Create Campaign
        </button>
      </motion.div>
    ) : (
      <>
        <OverviewStoryCard
          lead={campaigns[0]}
          onReadCase={() => (onOpenTab ? onOpenTab('case-builder') : onOpenDocument(campaigns[0]))}
        />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))',
            gap: '1.5rem',
          }}
        >
          {campaigns.map((campaign) => (
            <CampaignCard
              key={campaign.id}
              campaign={campaign}
              onEdit={onEditCampaign}
              onViewGrants={onViewGrants}
              onArchive={onArchive}
              onDelete={onDelete}
              onOpenDocument={onOpenDocument}
              userPermissions={userPermissions}
            />
          ))}
        </div>
      </>
    )}
  </>
);
