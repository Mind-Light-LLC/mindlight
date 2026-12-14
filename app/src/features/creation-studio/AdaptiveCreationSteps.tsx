import React from 'react';
import { Sparkles, Check } from 'lucide-react';
import { ADAPTIVE_CREATION_PRESETS, type AdaptiveCreationDomain } from './adaptiveCreationPresets';

export interface AdaptiveIntentPanelProps {
  domain: AdaptiveCreationDomain;
  accent: string;
  orgName?: string | null;
  selectedChoiceId: string;
  onSelectChoice: (choiceId: string) => void;
  onDraftWithPhil?: () => void;
  drafting?: boolean;
  provenance?: string | null;
}

/**
 * Shared calm intent-first opening strip used across Events, New Grant
 * Applications, and New Donor Emails. Mirrors the Campaigns Blueprint Stage 1
 * experience with a progressive 4-signal drafting indicator.
 */
export function AdaptiveIntentPanel({
  domain,
  accent,
  orgName,
  selectedChoiceId,
  onSelectChoice,
  onDraftWithPhil,
  drafting = false,
  provenance = null,
}: AdaptiveIntentPanelProps): JSX.Element {
  const preset = ADAPTIVE_CREATION_PRESETS[domain];
  const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
    new Date(),
  );

  return (
    <div
      data-testid={`adaptive-intent-${domain}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        padding: '0.95rem 1.05rem',
        borderRadius: '16px',
        border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.1))',
        background: 'var(--ml-color-bg-elevated, rgba(255,255,255,0.82))',
      }}
    >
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
            fontSize: '0.68rem',
            fontWeight: 700,
            letterSpacing: '0.07em',
            textTransform: 'uppercase',
            color: accent,
          }}
        >
          {orgName ? `Tailored for ${orgName}` : 'Org understanding active'} · {monthLabel}
        </span>
        {onDraftWithPhil ? (
          <button
            type="button"
            disabled={drafting}
            data-testid={`adaptive-draft-${domain}`}
            onClick={onDraftWithPhil}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.38rem',
              padding: '0.38rem 0.82rem',
              borderRadius: '999px',
              border: 'none',
              background: accent,
              color: '#ffffff',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: drafting ? 'wait' : 'pointer',
              opacity: drafting ? 0.78 : 1,
            }}
          >
            <Sparkles size={13} />
            {drafting ? 'Drafting with Phil...' : 'Draft with Phil'}
          </button>
        ) : null}
      </div>

      <div>
        <div
          style={{
            fontFamily: 'Fraunces, Georgia, serif',
            fontSize: '1.05rem',
            fontWeight: 600,
            color: 'var(--ml-color-text-primary, #0f172a)',
          }}
        >
          {preset.question}
        </div>
        <div
          style={{
            marginTop: '0.2rem',
            fontSize: '0.77rem',
            color: 'var(--ml-color-text-muted, #64748b)',
          }}
        >
          {preset.subtitle}
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: '0.45rem',
        }}
      >
        {preset.choices.map((choice) => {
          const active = selectedChoiceId === choice.id;
          return (
            <button
              key={choice.id}
              type="button"
              aria-pressed={active}
              data-testid={`adaptive-choice-${domain}-${choice.id}`}
              onClick={() => onSelectChoice(choice.id)}
              style={{
                textAlign: 'left',
                padding: '0.6rem 0.68rem',
                borderRadius: '12px',
                border: active
                  ? `1.5px solid ${accent}`
                  : '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.1))',
                background: active
                  ? `color-mix(in srgb, ${accent} 9%, transparent)`
                  : 'transparent',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.22rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.3rem',
                }}
              >
                <span
                  style={{
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    color: 'var(--ml-color-text-primary, #0f172a)',
                  }}
                >
                  {choice.title}
                </span>
                {active ? <Check size={12} color={accent} /> : null}
              </div>
              <span
                style={{
                  fontSize: '0.69rem',
                  lineHeight: 1.35,
                  color: 'var(--ml-color-text-muted, #64748b)',
                }}
              >
                {choice.subtitle}
              </span>
            </button>
          );
        })}
      </div>

      {drafting ? (
        <div
          data-testid={`adaptive-drafting-${domain}`}
          style={{
            padding: '0.55rem 0.72rem',
            borderRadius: '10px',
            background: `color-mix(in srgb, ${accent} 7%, transparent)`,
            border: `1px solid color-mix(in srgb, ${accent} 22%, transparent)`,
            fontSize: '0.74rem',
            color: 'var(--ml-color-text-primary, #0f172a)',
          }}
        >
          Reading {monthLabel} timing, recent Phil chats, confirmed org memory, and past{' '}
          {domain.replace('_', ' ')} history...
        </div>
      ) : provenance ? (
        <div
          data-testid={`adaptive-provenance-${domain}`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.38rem',
            padding: '0.42rem 0.68rem',
            borderRadius: '10px',
            background: `color-mix(in srgb, ${accent} 7%, transparent)`,
            border: `1px solid color-mix(in srgb, ${accent} 20%, transparent)`,
            fontSize: '0.73rem',
            color: 'var(--ml-color-text-primary, #0f172a)',
          }}
        >
          <Sparkles size={12} color={accent} />
          <span>
            <strong>{provenance}</strong> · Edit any field below before saving.
          </span>
        </div>
      ) : null}
    </div>
  );
}
