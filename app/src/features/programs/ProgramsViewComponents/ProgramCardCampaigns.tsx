import { Rocket } from 'lucide-react';
import { colors } from '@styles/tokens';

const INK = 'var(--ml-color-text-primary, #111827)';
const INK_MUTED = 'var(--ml-color-text-muted, #64748b)';

export type CampaignRowModel = {
  id?: string | null;
  name?: string | null;
  status?: string | null;
  raised?: unknown;
  goal?: unknown;
  program_id?: string | null;
  linked_program_id?: string | null;
  program?: unknown;
};

function formatMoney(value: unknown): string {
  if (typeof value !== 'number' && typeof value !== 'string') return 'Not recorded';
  if (typeof value === 'string' && value.trim() === '') return 'Not recorded';
  const amount = Number(value);
  return Number.isFinite(amount) ? `$${amount.toLocaleString()}` : 'Not recorded';
}

export function ProgramCardCampaigns({
  campaigns,
  programId,
}: {
  campaigns: CampaignRowModel[];
  programId: string;
}) {
  return (
    <div
      style={{
        marginTop: '1rem',
        padding: '0.9rem 1rem',
        background: colors.successTint08,
        border: `1px solid ${colors.successTint25}`,
        borderRadius: '14px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.45rem',
          marginBottom: '0.65rem',
          fontSize: '0.75rem',
          fontWeight: '800',
          color: colors.successDark,
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
        }}
      >
        <Rocket size={13} />
        Linked Campaigns
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {campaigns.map((campaign, idx) => {
          const rowKey =
            typeof campaign.id === 'string' && campaign.id.trim()
              ? campaign.id
              : `campaign-${programId}-${idx}`;
          const cname = typeof campaign.name === 'string' ? campaign.name : 'Campaign';
          const cstatus =
            typeof campaign.status === 'string' && campaign.status.trim()
              ? campaign.status.trim()
              : 'Status not recorded';
          return (
            <div
              key={rowKey}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.65rem 0.75rem',
                background: 'var(--ml-color-surface-card, #fff)',
                border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
                borderRadius: '10px',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '0.78rem',
                    fontWeight: '700',
                    color: INK,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {cname}
                </div>
                <div
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: '600',
                    color: INK_MUTED,
                    textTransform: 'capitalize',
                  }}
                >
                  {cstatus}
                </div>
              </div>

              <div
                style={{
                  flexShrink: 0,
                  textAlign: 'right',
                  fontSize: '0.72rem',
                  fontWeight: '700',
                  color: INK,
                }}
              >
                {formatMoney(campaign.raised)} / {formatMoney(campaign.goal)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
