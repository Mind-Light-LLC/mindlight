import React from 'react';
import { Link2, Target, Layers, History, ChevronDown, ChevronUp } from 'lucide-react';
import type { CampaignMode } from './campaignDraftContract';
import type { CampaignOrgUnderstanding, PastCampaignSummary } from './campaignOrgContext';

export interface CampaignIntentGateProps {
  org: CampaignOrgUnderstanding;
  accent: string;
  mode: CampaignMode;
  selectedProgramId: string | null;
  programOptions: Array<{ id: string; name: string }>;
  onModeChange: (mode: CampaignMode) => void;
  onProgramChange: (programId: string | null) => void;
  onContinueBlank: (mode: CampaignMode) => void;
  onSeedPast: (past: PastCampaignSummary) => void;
}

const CHOICES: Array<{
  id: CampaignMode;
  title: string;
  description: string;
  badge: string;
  icon: 'link' | 'target' | 'layers';
}> = [
  {
    id: 'fundraising',
    title: 'Create a fundraising link',
    description: 'Raise money with a shareable giving page, goal progress, and donor-facing copy.',
    badge: 'Giving link',
    icon: 'link',
  },
  {
    id: 'goal',
    title: 'Set a goal',
    description: 'Track an internal target or multi-stage program effort without a public ask.',
    badge: 'Stages & milestones',
    icon: 'target',
  },
  {
    id: 'initiative',
    title: 'Both: multi-stage goal + fundraising link',
    description: 'Break a bigger initiative into phases and raise money toward it with one link.',
    badge: 'Phases + link',
    icon: 'layers',
  },
];

function ChoiceIcon({ kind, color }: { kind: 'link' | 'target' | 'layers'; color: string }) {
  if (kind === 'link') return <Link2 size={18} color={color} />;
  if (kind === 'target') return <Target size={18} color={color} />;
  return <Layers size={18} color={color} />;
}

function OrgFacetsHeader({ org, accent }: { org: CampaignOrgUnderstanding; accent: string }) {
  const [showFacets, setShowFacets] = React.useState(false);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          flexWrap: 'wrap',
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            fontSize: '0.73rem',
            fontWeight: 700,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: 'var(--ml-color-text-muted, #64748b)',
          }}
        >
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '999px',
              background: accent,
              boxShadow: `0 0 0 3px color-mix(in srgb, ${accent} 18%, transparent)`,
            }}
          />
          Tailored for {org.orgName}
        </span>
        <button
          type="button"
          onClick={() => setShowFacets((prev) => !prev)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            padding: '0.2rem 0.55rem',
            borderRadius: '999px',
            border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.1))',
            background: 'transparent',
            color: 'var(--ml-color-text-muted, #64748b)',
            fontSize: '0.71rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {org.facets.length} org facts
          {showFacets ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </button>
      </div>
      {showFacets ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: '0.45rem',
          }}
        >
          {org.facets.map((f) => (
            <div
              key={f.id}
              style={{
                padding: '0.55rem 0.65rem',
                borderRadius: '12px',
                background: 'var(--ml-color-surface-card)',
                border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.07))',
              }}
            >
              <div
                style={{
                  fontSize: '0.67rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  color: 'var(--ml-color-text-muted, #64748b)',
                }}
              >
                {f.label}
              </div>
              <div
                style={{
                  marginTop: '0.2rem',
                  fontSize: '0.75rem',
                  lineHeight: 1.38,
                  color: 'var(--ml-color-text-primary, #0f172a)',
                }}
              >
                {f.summary}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function PastCampaignReuseStrip({
  pastCampaigns,
  accent,
  onSeedPast,
}: {
  pastCampaigns: PastCampaignSummary[];
  accent: string;
  onSeedPast: (past: PastCampaignSummary) => void;
}) {
  if (pastCampaigns.length === 0) return null;
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        paddingTop: '1rem',
        borderTop: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.08))',
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          fontSize: '0.76rem',
          fontWeight: 700,
          color: 'var(--ml-color-text-muted, #64748b)',
        }}
      >
        <History size={13} color={accent} />
        Or reuse a campaign you ran before
      </span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
        {pastCampaigns.map((past) => (
          <button
            key={past.id}
            type="button"
            onClick={() => onSeedPast(past)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.46rem 0.8rem',
              borderRadius: '999px',
              border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.12))',
              background: 'var(--ml-color-bg-elevated, #ffffff)',
              color: 'var(--ml-color-text-primary, #0f172a)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <span>{past.name}</span>
            <span
              style={{
                fontSize: '0.73rem',
                fontVariantNumeric: 'tabular-nums',
                color: 'var(--ml-color-text-muted, #64748b)',
              }}
            >
              ${past.raised.toLocaleString('en-US')}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function CampaignIntentGate({
  org,
  accent,
  mode,
  selectedProgramId,
  programOptions,
  onModeChange,
  onProgramChange,
  onContinueBlank,
  onSeedPast,
}: CampaignIntentGateProps): JSX.Element {
  return (
    <div
      data-testid="campaign-intent-gate"
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingTop: '0.2rem' }}
    >
      <OrgFacetsHeader org={org} accent={accent} />

      <div>
        <h3
          style={{
            margin: 0,
            fontFamily: 'Fraunces, Georgia, serif',
            fontSize: '1.38rem',
            fontWeight: 600,
            lineHeight: 1.25,
            letterSpacing: '-0.02em',
            color: 'var(--ml-color-text-primary, #0f172a)',
          }}
        >
          Are you setting a goal or creating a fundraising link?
        </h3>
        <p
          style={{
            margin: '0.35rem 0 0',
            fontSize: '0.84rem',
            lineHeight: 1.45,
            color: 'var(--ml-color-text-muted, #64748b)',
          }}
        >
          Pick what fits best and Phil will draft the details from what we know about your work. You
          can edit everything next.
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {CHOICES.map((choice) => {
          const active = mode === choice.id;
          return (
            <button
              key={choice.id}
              type="button"
              aria-pressed={active}
              data-testid={`intent-choice-${choice.id}`}
              onClick={() => onModeChange(choice.id)}
              style={{
                textAlign: 'left',
                padding: '0.9rem 1rem',
                borderRadius: '16px',
                border: active
                  ? `1.5px solid ${accent}`
                  : '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.1))',
                background: active
                  ? `color-mix(in srgb, ${accent} 8%, var(--ml-color-bg-elevated, #ffffff))`
                  : 'var(--ml-color-bg-elevated, rgba(255,255,255,0.72))',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.85rem',
              }}
            >
              <span
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '11px',
                  background: active
                    ? `color-mix(in srgb, ${accent} 16%, transparent)`
                    : 'var(--ml-color-surface-card)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  marginTop: '1px',
                }}
              >
                <ChoiceIcon
                  kind={choice.icon}
                  color={active ? accent : 'var(--ml-color-text-muted)'}
                />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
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
                      fontSize: '0.92rem',
                      fontWeight: 700,
                      color: 'var(--ml-color-text-primary, #0f172a)',
                    }}
                  >
                    {choice.title}
                  </span>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      padding: '0.18rem 0.5rem',
                      borderRadius: '999px',
                      background: active
                        ? `color-mix(in srgb, ${accent} 14%, transparent)`
                        : 'var(--ml-color-surface-card)',
                      color: active ? accent : 'var(--ml-color-text-muted, #64748b)',
                      flexShrink: 0,
                    }}
                  >
                    {choice.badge}
                  </span>
                </div>
                <p
                  style={{
                    margin: '0.25rem 0 0',
                    fontSize: '0.8rem',
                    lineHeight: 1.42,
                    color: 'var(--ml-color-text-muted)',
                  }}
                >
                  {choice.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {programOptions.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 600,
              color: 'var(--ml-color-text-muted, #64748b)',
            }}
          >
            For which program? (optional)
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {programOptions.map((prog) => {
              const active = selectedProgramId === prog.id;
              return (
                <button
                  key={prog.id}
                  type="button"
                  onClick={() => onProgramChange(active ? null : prog.id)}
                  style={{
                    padding: '0.32rem 0.72rem',
                    borderRadius: '999px',
                    border: active
                      ? `1.5px solid ${accent}`
                      : '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.12))',
                    background: active
                      ? `color-mix(in srgb, ${accent} 12%, transparent)`
                      : 'transparent',
                    color: active ? accent : 'var(--ml-color-text-muted)',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {prog.name}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ fontSize: '0.76rem', color: 'var(--ml-color-text-muted, #64748b)' }}>
          Press <strong>Draft with Phil</strong> below, or skip straight to the form.
        </span>
        <button
          type="button"
          data-testid="start-blank-button"
          onClick={() => onContinueBlank(mode)}
          style={{
            padding: '0.38rem 0.78rem',
            borderRadius: '999px',
            border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.12))',
            background: 'transparent',
            color: 'var(--ml-color-text-muted)',
            fontSize: '0.78rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Write it myself
        </button>
      </div>

      <PastCampaignReuseStrip
        pastCampaigns={org.pastCampaigns}
        accent={accent}
        onSeedPast={onSeedPast}
      />
    </div>
  );
}
