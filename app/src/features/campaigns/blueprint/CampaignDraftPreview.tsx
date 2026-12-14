import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import { CampaignCard } from '../components/CampaignCard';
import { GivingPagePreviewCard, PlannedPhasesCard } from './CampaignPreviewExtras';
import type { CampaignDraftPayload } from './campaignDraftContract';

export interface CampaignDraftPreviewProps {
  draft: CampaignDraftPayload;
  accent?: string;
}

const noop = (): void => {};

const MODE_BADGE_LABELS: Record<CampaignDraftPayload['campaignMode'], string> = {
  fundraising: 'Fundraising campaign',
  goal: 'Program goal',
  initiative: 'Multi-stage initiative',
};

export function CampaignDraftPreview({
  draft,
  accent = DASHBOARD_TAB_ACCENTS.campaigns,
}: CampaignDraftPreviewProps): JSX.Element {
  const displayName = draft.name.trim() === '' ? 'Untitled campaign' : draft.name;
  const displayImpact = draft.impactStatement ?? draft.description ?? '';
  const displayGoal = draft.goal ?? 10000;

  const model = {
    id: 'preview',
    name: displayName,
    description: displayImpact,
    status: draft.status,
    goal: draft.goal ?? 0,
    raised: 0,
    donorCount: 0,
    grantCount: 0,
    campaign_type: draft.campaignType,
  };

  const showGivingPreview = draft.campaignMode !== 'goal' && Boolean(draft.fundraisingLink);
  const showPhases = draft.campaignMode !== 'fundraising' && draft.phases.length > 0;

  return (
    <div
      data-testid="campaign-draft-preview"
      aria-label="Campaign card preview"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.24rem 0.62rem',
            borderRadius: '999px',
            background: `color-mix(in srgb, ${accent} 11%, transparent)`,
            color: accent,
            fontSize: '0.72rem',
            fontWeight: 700,
          }}
        >
          {MODE_BADGE_LABELS[draft.campaignMode]}
        </span>
        {draft.draftProvenance ? (
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 600,
              color: 'var(--ml-color-text-muted, #64748b)',
            }}
          >
            Phil draft
          </span>
        ) : null}
      </div>

      <div
        style={{
          pointerEvents: 'none',
          borderColor: accent,
          overflow: 'hidden',
          borderRadius: '20px',
        }}
      >
        <CampaignCard
          campaign={model}
          onEdit={noop}
          onViewGrants={noop}
          onDelete={noop}
          onArchive={noop}
          onOpenDocument={noop}
          userPermissions={{ canEditCampaigns: false }}
        />
      </div>

      {showGivingPreview && draft.fundraisingLink ? (
        <GivingPagePreviewCard
          displayName={displayName}
          displayImpact={displayImpact}
          displayGoal={displayGoal}
          fundraisingLink={draft.fundraisingLink}
          accent={accent}
        />
      ) : null}

      {showPhases ? <PlannedPhasesCard phases={draft.phases} accent={accent} /> : null}
    </div>
  );
}
