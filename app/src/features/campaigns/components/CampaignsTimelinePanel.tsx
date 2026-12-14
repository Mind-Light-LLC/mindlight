import React from 'react';
import { Plus, Target } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

type CampaignRow = Record<string, unknown> & {
  id: string | number;
  name?: string;
  start_date?: string | null;
  end_date?: string | null;
  status?: string | null;
};

export interface CampaignsTimelinePanelProps {
  campaigns: CampaignRow[];
  selectedCampaign: CampaignRow | null;
  setSelectedCampaign: (c: CampaignRow | undefined) => void;
  planType: string;
  canCreateCampaigns: boolean;
  onNewCampaign: () => void;
}

export const CampaignsTimelinePanel = ({
  campaigns,
  selectedCampaign,
  setSelectedCampaign,
  planType: _planType,
  canCreateCampaigns,
  onNewCampaign,
}: CampaignsTimelinePanelProps) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '0.75rem 1.25rem',
        ...neutralGlass(),
        border: '1px solid rgba(0,0,0,0.06)',
        borderRadius: '16px',
        boxShadow: '0 2px 10px rgba(0,0,0,0.02)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
        }}
      >
        <Target size={16} color="#2563EB" />
        <span
          style={{
            fontSize: '0.78rem',
            fontWeight: '700',
            color: '#888',
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
          }}
        >
          Active Campaign
        </span>
      </div>
      {campaigns.length > 0 ? (
        <CustomSelect
          variant="inline"
          value={String(selectedCampaign?.id || campaigns[0]?.id)}
          onChange={(e) => {
            const val = e.target.value;
            const campaign = campaigns.find((c) => String(c.id) === val);
            setSelectedCampaign(campaign);
          }}
          // `accentGlass('#2563EB')` did two things, both now handled elsewhere:
          // the box (dropped by the inline variant) and the Campaigns blue,
          // which the trigger picks up from `--ml-workspace-accent` when open.
          style={{ minWidth: '250px' }}
        >
          {campaigns.map((c) => (
            <option key={String(c.id)} value={String(c.id)}>
              {c.name}
            </option>
          ))}
        </CustomSelect>
      ) : (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.5rem 1rem',
            background: 'rgba(0,0,0,0.02)',
            borderRadius: '10px',
            border: '1px dashed rgba(0,0,0,0.1)',
          }}
        >
          <span
            style={{
              fontSize: '0.82rem',
              fontWeight: '600',
              color: 'var(--ml-color-text-muted, #aaa)',
            }}
          >
            No campaigns created yet
          </span>
          <button
            onClick={onNewCampaign}
            disabled={!canCreateCampaigns}
            type="button"
            style={{
              padding: '0.3rem 0.75rem',
              ...accentGlass('#2563EB'),
              border: 'none',
              borderRadius: '7px',
              color: '#fff',
              fontSize: '0.7rem',
              fontWeight: '700',
              cursor: canCreateCampaigns ? 'pointer' : 'not-allowed',
              opacity: canCreateCampaigns ? 1 : 0.6,
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
            }}
          >
            <Plus size={12} />
            Create
          </button>
        </div>
      )}
    </div>

    {selectedCampaign || campaigns[0] ? (
      <TimelineBoard campaign={(selectedCampaign || campaigns[0]) as CampaignRow} />
    ) : (
      <p style={{ margin: 0, fontSize: 13, color: 'var(--ml-color-text-muted)' }}>
        No campaign is selected. Dates appear here only after they are saved on a campaign.
      </p>
    )}
  </div>
);

function formatRecordedDay(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const date = new Date(value.includes('T') ? value : `${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const TimelineBoard = ({ campaign }: { campaign?: CampaignRow }) => {
  const campaignName = campaign?.name?.trim() || 'Untitled campaign';
  const start = formatRecordedDay(campaign?.start_date);
  const end = formatRecordedDay(campaign?.end_date);
  const status = typeof campaign?.status === 'string' ? campaign.status.trim() : '';
  const moments = [start ? ['Starts', start] : null, end ? ['Ends', end] : null].filter(
    (row): row is [string, string] => row !== null,
  );

  return (
    <>
      <div style={S.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={S.mono}>TIMELINE · DATES ON THIS CAMPAIGN</span>
          <span style={S.mono}>
            {campaignName}
            {status ? ` · ${status.replace(/_/g, ' ')}` : ''}
          </span>
        </div>
        {moments.length === 0 ? (
          <p style={{ margin: '12px 0 0', fontSize: 13, color: 'var(--ml-color-text-muted)' }}>
            No start or end date is saved for {campaignName}. Add those dates on the campaign to
            place it on a calendar. This timeline does not add appeals, grant reports, or events
            that are not on the record.
          </p>
        ) : (
          moments.map(([label, when]) => (
            <div key={label} style={S.moment}>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ml-color-text-primary)' }}>
                {label}
              </div>
              <div style={S.mono}>{when}</div>
            </div>
          ))
        )}
      </div>
      <div style={S.mono}>Only the dates saved on this campaign are shown.</div>
    </>
  );
};

const bdr = '1px solid var(--ml-color-border-subtle)';
const S: Record<string, React.CSSProperties> = {
  card: {
    background: 'var(--ml-color-surface-card)',
    border: bdr,
    borderRadius: 12,
    padding: 24,
  },
  mono: {
    fontFamily: '"JetBrains Mono", monospace',
    fontSize: 11,
    color: 'var(--ml-color-text-muted)',
  },
  moment: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: 12,
    padding: '12px 0',
    borderBottom: bdr,
    alignItems: 'center',
  },
};
