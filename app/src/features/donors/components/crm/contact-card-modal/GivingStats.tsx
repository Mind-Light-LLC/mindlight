import { Calendar } from 'lucide-react';
import { DONOR_WORKSPACE_TOKENS } from '../../../donorWorkspaceTokens';

interface GivingStatsProps {
  selectedDonor: any;
}

const GivingStats = ({ selectedDonor }: GivingStatsProps) => {
  return (
    <>
      {/* Giving Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
        <div
          style={{
            textAlign: 'center',
            padding: '0.75rem',
            background: DONOR_WORKSPACE_TOKENS.bgSurface,
            borderRadius: '12px',
          }}
        >
          <div
            style={{
              fontSize: '1.3rem',
              fontWeight: '900',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              letterSpacing: '-0.5px',
            }}
          >
            $
            {selectedDonor.totalGiven.toLocaleString(undefined, {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}
          </div>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-muted, #999)',
              textTransform: 'uppercase',
              marginTop: '0.15rem',
            }}
          >
            Total Given
          </div>
        </div>
        <div
          style={{
            textAlign: 'center',
            padding: '0.75rem',
            background: DONOR_WORKSPACE_TOKENS.bgSurface,
            borderRadius: '12px',
          }}
        >
          <div
            style={{
              fontSize: '1.3rem',
              fontWeight: '900',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            {selectedDonor.giftCount}
          </div>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-muted, #999)',
              textTransform: 'uppercase',
              marginTop: '0.15rem',
            }}
          >
            Gifts
          </div>
        </div>
        <div
          style={{
            textAlign: 'center',
            padding: '0.75rem',
            background: DONOR_WORKSPACE_TOKENS.bgSurface,
            borderRadius: '12px',
          }}
        >
          <div
            style={{
              fontSize: '1.3rem',
              fontWeight: '900',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              letterSpacing: '-0.5px',
            }}
          >
            $
            {selectedDonor.giftCount > 0
              ? Math.round(selectedDonor.totalGiven / selectedDonor.giftCount).toLocaleString()
              : '0'}
          </div>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-muted, #999)',
              textTransform: 'uppercase',
              marginTop: '0.15rem',
            }}
          >
            Avg Gift
          </div>
        </div>
      </div>

      {/* Gift Timeline */}
      {(selectedDonor.firstGift || selectedDonor.lastGift) && (
        <div
          style={{
            display: 'flex',
            gap: '1.5rem',
            marginTop: '1rem',
            padding: '0.75rem 1rem',
            background: DONOR_WORKSPACE_TOKENS.bgSurface,
            borderRadius: '12px',
          }}
        >
          {selectedDonor.firstGift && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Calendar size={13} color={DONOR_WORKSPACE_TOKENS.faint} />
              <span
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--ml-color-text-muted, #999)',
                  fontWeight: '600',
                }}
              >
                First:
              </span>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: '700',
                  color: 'var(--ml-color-text-primary, #1a1a1a)',
                }}
              >
                {new Date(selectedDonor.firstGift).toLocaleDateString()}
              </span>
            </div>
          )}
          {selectedDonor.lastGift && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Calendar size={13} color={DONOR_WORKSPACE_TOKENS.faint} />
              <span
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--ml-color-text-muted, #999)',
                  fontWeight: '600',
                }}
              >
                Last:
              </span>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: '700',
                  color: 'var(--ml-color-text-primary, #1a1a1a)',
                }}
              >
                {new Date(selectedDonor.lastGift).toLocaleDateString()}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Campaigns */}
      {selectedDonor.campaigns?.length > 0 && (
        <div style={{ marginTop: '1rem' }}>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-muted, #999)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              marginBottom: '0.4rem',
            }}
          >
            Campaigns
          </div>
          <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
            {selectedDonor.campaigns.map((c, i) => (
              <span
                key={i}
                style={{
                  padding: '0.2rem 0.6rem',
                  background: DONOR_WORKSPACE_TOKENS.bgSurface,
                  borderRadius: '6px',
                  fontSize: '0.72rem',
                  fontWeight: '600',
                  color: DONOR_WORKSPACE_TOKENS.muted,
                }}
              >
                {c}
              </span>
            ))}
          </div>
        </div>
      )}
    </>
  );
};

export default GivingStats;
