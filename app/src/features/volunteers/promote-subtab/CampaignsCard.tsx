import React from 'react';
import { Mail, Megaphone, ArrowUpRight, Loader2 } from 'lucide-react';
import { FONT } from './constants';
import type { PromoteCampaign } from './types';

interface CampaignsCardProps {
  loading: boolean;
  campaigns: PromoteCampaign[];
  error: string | null;
}

const CampaignsCard = ({ loading, campaigns, error }: CampaignsCardProps) => (
  <div
    style={{
      background: 'var(--ml-glass-surface-bg, #fff)',
      borderRadius: '14px',
      border: '1px solid rgba(0,0,0,0.06)',
      padding: '1.5rem',
      fontFamily: FONT,
    }}
  >
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '1rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <Mail size={18} color="var(--ml-accent-volunteers, #7c3aed)" />
        <h4
          style={{
            margin: 0,
            fontSize: '0.95rem',
            fontWeight: '800',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            fontFamily: FONT,
          }}
        >
          Campaigns
        </h4>
      </div>
      <button
        style={{
          padding: '0.45rem 0.9rem',
          background: 'rgba(124,58,237,0.08)',
          color: 'var(--ml-accent-volunteers, #7c3aed)',
          border: '1px solid rgba(124,58,237,0.15)',
          borderRadius: '8px',
          fontSize: '0.75rem',
          fontWeight: '700',
          cursor: 'pointer',
          fontFamily: FONT,
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          transition: 'all 0.15s ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'rgba(124,58,237,0.15)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'rgba(124,58,237,0.08)';
        }}
      >
        Create Campaign
      </button>
    </div>

    {/* Campaign rows from real data */}
    {loading ? (
      <div
        style={{
          padding: '2rem',
          textAlign: 'center',
          color: '#888',
          fontSize: '0.85rem',
          fontFamily: FONT,
        }}
      >
        <Loader2
          size={20}
          color="var(--ml-accent-volunteers, #7c3aed)"
          style={{ animation: 'spin 1s linear infinite', display: 'inline-block' }}
        />
        <div style={{ marginTop: '0.5rem' }}>Loading campaigns...</div>
      </div>
    ) : error ? (
      <div
        role="alert"
        style={{
          padding: '2rem',
          textAlign: 'center',
          color: 'var(--ml-color-danger, #dc2626)',
          fontSize: '0.85rem',
          fontFamily: FONT,
          background: 'rgba(220,38,38,0.06)',
          borderRadius: '12px',
          border: '1px solid rgba(220,38,38,0.14)',
        }}
      >
        {error}
      </div>
    ) : campaigns.length > 0 ? (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {campaigns.map((campaign) => (
          <div
            key={campaign.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '1rem',
              background: 'rgba(0,0,0,0.02)',
              borderRadius: '12px',
              border: '1px solid rgba(0,0,0,0.04)',
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '0.9rem',
                  fontWeight: '700',
                  color: 'var(--ml-color-text-primary, #1a1a1a)',
                  fontFamily: FONT,
                }}
              >
                {campaign.name}
              </div>
              <div
                style={{
                  fontSize: '0.75rem',
                  color: '#888',
                  fontFamily: FONT,
                  marginTop: '0.15rem',
                }}
              >
                {campaign.start_date
                  ? `Started ${new Date(campaign.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
                  : `Created ${new Date(campaign.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
              <div style={{ textAlign: 'center' }}>
                <div
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: '700',
                    color:
                      campaign.status === 'active' ? 'var(--ml-color-success, #10b981)' : '#888',
                    fontFamily: FONT,
                    padding: '0.2rem 0.5rem',
                    borderRadius: '6px',
                    background:
                      campaign.status === 'active' ? 'rgba(16,185,129,0.08)' : 'rgba(0,0,0,0.05)',
                    textTransform: 'uppercase',
                  }}
                >
                  {campaign.status || 'draft'}
                </div>
              </div>
              {campaign.goal > 0 && (
                <div style={{ textAlign: 'center' }}>
                  <div
                    style={{
                      fontSize: '0.9rem',
                      fontWeight: '700',
                      color: '#3b82f6',
                      fontFamily: FONT,
                    }}
                  >
                    ${Number(campaign.raised || 0).toLocaleString()}
                  </div>
                  <div style={{ fontSize: '0.65rem', color: '#888', fontFamily: FONT }}>
                    of ${Number(campaign.goal).toLocaleString()}
                  </div>
                </div>
              )}
              {campaign.donor_count > 0 && (
                <div style={{ textAlign: 'center' }}>
                  <div
                    style={{
                      fontSize: '0.9rem',
                      fontWeight: '700',
                      color: 'var(--ml-color-success, #10b981)',
                      fontFamily: FONT,
                    }}
                  >
                    {campaign.donor_count}
                  </div>
                  <div style={{ fontSize: '0.65rem', color: '#888', fontFamily: FONT }}>Donors</div>
                </div>
              )}
              <button
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--ml-accent-volunteers, #7c3aed)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.2rem',
                  fontSize: '0.75rem',
                  fontWeight: '700',
                  fontFamily: FONT,
                }}
              >
                Details <ArrowUpRight size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>
    ) : (
      <div
        style={{
          padding: '2rem',
          textAlign: 'center',
          color: '#888',
          fontSize: '0.85rem',
          fontFamily: FONT,
          background: 'rgba(0,0,0,0.02)',
          borderRadius: '12px',
          border: '1px dashed rgba(0,0,0,0.1)',
        }}
      >
        <Megaphone size={24} color="#ccc" style={{ marginBottom: '0.5rem' }} />
        <div
          style={{
            fontWeight: '700',
            color: 'var(--ml-color-text-muted, #555)',
            marginBottom: '0.25rem',
          }}
        >
          No campaigns yet
        </div>
        <div>Create your first campaign to start recruiting volunteers.</div>
      </div>
    )}
  </div>
);

export default CampaignsCard;
