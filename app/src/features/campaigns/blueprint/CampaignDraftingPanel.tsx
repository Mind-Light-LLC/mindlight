import { ArrowLeft, Sparkles } from 'lucide-react';
import type { CampaignMode } from './campaignDraftContract';
import type { CampaignOrgUnderstanding } from './campaignOrgContext';

export interface CampaignDraftingPanelProps {
  org: CampaignOrgUnderstanding;
  accent: string;
  draftStep: number;
}

/**
 * Progressive 4-signal drafting screen shown while `blueprint-draft` gathers
 * seasonal, conversational, memory, and historical context for Phil.
 */
export function CampaignDraftingPanel({
  org,
  accent,
  draftStep,
}: CampaignDraftingPanelProps): JSX.Element {
  const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
    new Date(),
  );

  const items = [
    {
      step: 1,
      label: 'Time of year & giving window',
      detail: `${monthLabel} · Year-end & Q1 planning window`,
    },
    {
      step: 2,
      label: 'Recent team conversations with Phil',
      detail: org.recentConversations[0]
        ? `${org.recentConversations[0].when}: ${org.recentConversations[0].summary}`
        : 'Checking recent working memory',
    },
    {
      step: 3,
      label: 'Verified org understanding & house rules',
      detail: `${org.facets.length} confirmed facets · ${org.causeLabel} · ${org.typicalAskRange}`,
    },
    {
      step: 4,
      label: 'Past campaigns around this time of year',
      detail: org.seasonalPattern,
    },
  ];

  return (
    <div
      data-testid="campaign-drafting-state"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.95rem',
        padding: '1.35rem 1.25rem',
        borderRadius: '18px',
        background: `color-mix(in srgb, ${accent} 6%, var(--ml-color-bg-elevated, #ffffff))`,
        border: `1px solid color-mix(in srgb, ${accent} 24%, transparent)`,
      }}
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
            fontSize: '0.72rem',
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: accent,
          }}
        >
          Drafting with Phil · Live Context
        </span>
        <span
          style={{
            fontSize: '0.72rem',
            fontWeight: 600,
            color: 'var(--ml-color-text-muted, #64748b)',
          }}
        >
          Step {Math.min(draftStep, 4)} of 4
        </span>
      </div>
      <div
        style={{
          fontFamily: 'Fraunces, Georgia, serif',
          fontSize: '1.22rem',
          fontWeight: 600,
          color: 'var(--ml-color-text-primary, #0f172a)',
        }}
      >
        Gathering context for {org.orgName}...
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
        {items.map((item) => {
          const done = draftStep > item.step;
          const active = draftStep === item.step;
          return (
            <div
              key={item.step}
              style={{
                padding: '0.68rem 0.8rem',
                borderRadius: '13px',
                border: active
                  ? `1.5px solid ${accent}`
                  : '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.08))',
                background: done || active ? 'var(--ml-color-bg-elevated, #ffffff)' : 'transparent',
                opacity: draftStep >= item.step ? 1 : 0.42,
                transition: 'opacity 220ms ease, border-color 220ms ease',
              }}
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
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    color:
                      done || active
                        ? 'var(--ml-color-text-primary, #0f172a)'
                        : 'var(--ml-color-text-muted, #64748b)',
                  }}
                >
                  {done ? '✓ ' : active ? '● ' : ''}
                  {item.label}
                </span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    color: done
                      ? 'var(--ml-color-success-ink)'
                      : active
                        ? accent
                        : 'var(--ml-color-text-muted, #64748b)',
                  }}
                >
                  {done ? 'Loaded' : active ? 'Reading...' : 'Queued'}
                </span>
              </div>
              <div
                style={{
                  marginTop: '0.22rem',
                  fontSize: '0.75rem',
                  lineHeight: 1.4,
                  color: 'var(--ml-color-text-muted)',
                }}
              >
                {item.detail}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CampaignIntentSummaryCard({
  org,
  mode,
  accent,
}: {
  org: CampaignOrgUnderstanding;
  mode: CampaignMode;
  accent: string;
}): JSX.Element {
  return (
    <div
      data-testid="campaign-intent-summary"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem',
        padding: '1.1rem',
        borderRadius: '18px',
        background: 'var(--ml-color-bg-elevated, rgba(255,255,255,0.92))',
        border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.09))',
      }}
    >
      <div
        style={{
          fontSize: '0.72rem',
          fontWeight: 700,
          letterSpacing: '0.07em',
          textTransform: 'uppercase',
          color: accent,
        }}
      >
        What Phil will set up
      </div>
      <div
        style={{
          fontSize: '0.95rem',
          fontWeight: 700,
          color: 'var(--ml-color-text-primary, #0f172a)',
          lineHeight: 1.35,
        }}
      >
        {mode === 'fundraising'
          ? 'Fundraising appeal + shareable giving link'
          : mode === 'goal'
            ? 'Internal program goal + stage tracker'
            : 'Multi-stage initiative + giving link'}
      </div>
      <ul
        style={{
          margin: 0,
          paddingLeft: '1.1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.45rem',
          fontSize: '0.8rem',
          lineHeight: 1.4,
          color: 'var(--ml-color-text-muted)',
        }}
      >
        <li>Plain-English name, donor impact line, and internal notes</li>
        <li>
          Curated for {org.orgName} ({org.typicalAskRange})
        </li>
        {mode !== 'goal' ? (
          <li>Shareable giving URL at mindlight.studio/give/{org.orgSlug}/...</li>
        ) : null}
        {mode !== 'fundraising' ? <li>Starter stages your team can edit and track</li> : null}
      </ul>
    </div>
  );
}

export function CampaignComposerHeaderBar({
  accent,
  provenance,
  onBackToIntent,
  onDraftWithPhil,
}: {
  accent: string;
  provenance: string | null;
  onBackToIntent: () => void;
  onDraftWithPhil?: () => void;
}): JSX.Element {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          onClick={onBackToIntent}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.28rem 0.65rem',
            borderRadius: '999px',
            border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.12))',
            background: 'transparent',
            color: 'var(--ml-color-text-muted)',
            fontSize: '0.75rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <ArrowLeft size={13} />
          Change setup type
        </button>
        {onDraftWithPhil ? (
          <button
            type="button"
            onClick={onDraftWithPhil}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.28rem 0.7rem',
              borderRadius: '999px',
              border: `1px solid color-mix(in srgb, ${accent} 30%, transparent)`,
              background: `color-mix(in srgb, ${accent} 8%, transparent)`,
              color: accent,
              fontSize: '0.74rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Sparkles size={12} />
            Re-draft with Phil
          </button>
        ) : null}
      </div>
      {provenance ? (
        <div
          data-testid="campaign-draft-provenance"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.45rem 0.72rem',
            borderRadius: '11px',
            background: `color-mix(in srgb, ${accent} 8%, transparent)`,
            border: `1px solid color-mix(in srgb, ${accent} 20%, transparent)`,
            fontSize: '0.74rem',
            color: 'var(--ml-color-text-primary, #0f172a)',
          }}
        >
          <Sparkles size={12} color={accent} style={{ flexShrink: 0 }} />
          <span>
            <strong>{provenance}</strong> · Edit anything below before creating.
          </span>
        </div>
      ) : null}
    </div>
  );
}
