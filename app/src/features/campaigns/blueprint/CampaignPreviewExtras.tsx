import React from 'react';
import { Link2, Check, Copy, Layers, Heart } from 'lucide-react';
import type { CampaignPhaseDraft } from './campaignDraftContract';

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function GivingPagePreviewCard({
  displayName,
  displayImpact,
  displayGoal,
  fundraisingLink,
  accent,
}: {
  displayName: string;
  displayImpact: string;
  displayGoal: number;
  fundraisingLink: string;
  accent: string;
}): JSX.Element {
  const [copied, setCopied] = React.useState(false);

  const handleCopyLink = (): void => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(fundraisingLink).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      data-testid="campaign-preview-giving-page"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          padding: '0 0.15rem',
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.7rem',
            fontWeight: 700,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: 'var(--ml-color-text-muted, #64748b)',
          }}
        >
          <Link2 size={12} color={accent} />
          Giving page preview
        </span>
        <button
          type="button"
          data-testid="copy-giving-link-button"
          onClick={handleCopyLink}
          title={fundraisingLink}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.3rem',
            padding: '0.26rem 0.65rem',
            borderRadius: '999px',
            border: copied
              ? `1px solid ${accent}`
              : '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.14))',
            background: copied ? accent : 'var(--ml-color-bg-elevated, #ffffff)',
            color: copied ? '#ffffff' : 'var(--ml-color-text-primary, #0f172a)',
            fontSize: '0.71rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? 'Link copied' : 'Copy link'}
        </button>
      </div>

      <div
        style={{
          borderRadius: '16px',
          overflow: 'hidden',
          border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.1))',
          background: 'var(--ml-color-bg-elevated, #ffffff)',
          boxShadow: '0 6px 20px rgba(15,23,42,0.06)',
        }}
      >
        <div
          style={{
            padding: '0.75rem 0.85rem',
            background: `linear-gradient(135deg, color-mix(in srgb, ${accent} 16%, transparent) 0%, color-mix(in srgb, ${accent} 5%, transparent) 100%)`,
            borderBottom: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.06))',
          }}
        >
          <div
            style={{
              fontSize: '0.66rem',
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: accent,
            }}
          >
            mindlight.studio · Tax-deductible gift
          </div>
          <div
            style={{
              marginTop: '0.22rem',
              fontFamily: 'Fraunces, Georgia, serif',
              fontSize: '0.96rem',
              fontWeight: 700,
              lineHeight: 1.25,
              color: 'var(--ml-color-text-primary, #0f172a)',
            }}
          >
            {displayName}
          </div>
        </div>

        <div
          style={{
            padding: '0.78rem 0.85rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.65rem',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: '0.75rem',
              lineHeight: 1.42,
              color: 'var(--ml-color-text-muted)',
            }}
          >
            {displayImpact || 'Your donor-facing impact sentence will appear here.'}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.72rem',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <strong style={{ color: 'var(--ml-color-text-primary, #0f172a)' }}>$0 raised</strong>
              <span style={{ color: 'var(--ml-color-text-muted, #64748b)' }}>
                of {formatCurrency(displayGoal)}
              </span>
            </div>
            <div
              style={{
                height: '5px',
                borderRadius: '999px',
                background: 'var(--ml-color-surface-card)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{ width: '8%', height: '100%', borderRadius: '999px', background: accent }}
              />
            </div>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: '0.32rem',
            }}
          >
            {['$25', '$75', '$150', 'Other'].map((tier, idx) => (
              <div
                key={tier}
                style={{
                  textAlign: 'center',
                  padding: '0.3rem 0.2rem',
                  borderRadius: '8px',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  border:
                    idx === 1
                      ? `1.5px solid ${accent}`
                      : '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.12))',
                  background:
                    idx === 1 ? `color-mix(in srgb, ${accent} 10%, transparent)` : 'transparent',
                  color: idx === 1 ? accent : 'var(--ml-color-text-primary, #0f172a)',
                }}
              >
                {tier}
              </div>
            ))}
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.38rem',
              padding: '0.46rem 0.7rem',
              borderRadius: '10px',
              background: accent,
              color: '#ffffff',
              fontSize: '0.76rem',
              fontWeight: 700,
            }}
          >
            <Heart size={12} fill="#ffffff" />
            Give to this campaign
          </div>
        </div>
      </div>
    </div>
  );
}

export function PlannedPhasesCard({
  phases,
  accent,
}: {
  phases: CampaignPhaseDraft[];
  accent: string;
}): JSX.Element {
  return (
    <div
      data-testid="campaign-preview-phases"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.42rem',
        padding: '0.72rem 0.82rem',
        borderRadius: '14px',
        border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.1))',
        background: 'var(--ml-color-bg-elevated, rgba(255,255,255,0.85))',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          fontSize: '0.72rem',
          fontWeight: 700,
          color: 'var(--ml-color-text-muted, #64748b)',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
        }}
      >
        <Layers size={12} color={accent} />
        {phases.length} stages planned
      </div>
      {phases.map((phase, idx) => (
        <div
          key={phase.id}
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.45rem',
            fontSize: '0.75rem',
            lineHeight: 1.35,
            color: 'var(--ml-color-text-primary, #0f172a)',
          }}
        >
          <span
            style={{
              width: '18px',
              height: '18px',
              borderRadius: '999px',
              background: `color-mix(in srgb, ${accent} 14%, transparent)`,
              color: accent,
              fontSize: '0.68rem',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              marginTop: '1px',
            }}
          >
            {idx + 1}
          </span>
          <span style={{ fontWeight: 600 }}>{phase.title || `Stage ${idx + 1}`}</span>
        </div>
      ))}
    </div>
  );
}
