import {
  ComposerSection,
  controlFieldStyle,
  controlHintBlockStyle,
  controlInputStyle,
  controlLabelStyle,
} from '@features/creation-studio';
import { buildFundraisingLink, type CampaignOrgUnderstanding } from './campaignOrgContext';
import type { CampaignDraftPayload } from './campaignDraftContract';

export interface CampaignIntentFieldsProps {
  draft: CampaignDraftPayload;
  accent: string;
  orgUnderstanding: CampaignOrgUnderstanding | null;
  patch: (partial: Partial<CampaignDraftPayload>) => void;
}

export function CampaignIntentFields({
  draft,
  accent,
  orgUnderstanding,
  patch,
}: CampaignIntentFieldsProps): JSX.Element {
  const includesFundraising = draft.campaignMode !== 'goal';
  const includesPhases = draft.campaignMode !== 'fundraising';

  const handlePhaseChange = (index: number, field: 'title' | 'summary', value: string): void => {
    patch({
      phases: draft.phases.map((phase, idx) =>
        idx === index ? { ...phase, [field]: value } : phase,
      ),
    });
  };

  const handleAddPhase = (): void => {
    const nextIndex = draft.phases.length + 1;
    patch({
      phases: [
        ...draft.phases,
        { id: `phase-${nextIndex}`, title: `Phase ${nextIndex}: `, summary: '' },
      ],
    });
  };

  return (
    <>
      {includesPhases ? (
        <ComposerSection
          label="Multi-stage phases"
          hint="Break the initiative into concrete stages your team can track"
          accent={accent}
          filled={draft.phases.length}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {draft.phases.map((phase, idx) => (
              <div
                key={phase.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.35rem',
                  padding: '0.65rem 0.75rem',
                  borderRadius: '12px',
                  border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.09))',
                  background: 'var(--ml-color-surface-card)',
                }}
              >
                <input
                  type="text"
                  value={phase.title}
                  aria-label={`Phase ${idx + 1} title`}
                  placeholder={`Phase ${idx + 1} title`}
                  onChange={(event) => handlePhaseChange(idx, 'title', event.target.value)}
                  style={{ ...controlInputStyle, fontWeight: 600 }}
                />
                <input
                  type="text"
                  value={phase.summary}
                  aria-label={`Phase ${idx + 1} summary`}
                  placeholder="What marks this phase complete"
                  onChange={(event) => handlePhaseChange(idx, 'summary', event.target.value)}
                  style={controlInputStyle}
                />
              </div>
            ))}
            <button
              type="button"
              onClick={handleAddPhase}
              style={{
                alignSelf: 'flex-start',
                padding: '0.35rem 0.75rem',
                borderRadius: '999px',
                border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.14))',
                background: 'transparent',
                color: 'var(--ml-color-text-primary, #0f172a)',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              + Add phase
            </button>
          </div>
        </ComposerSection>
      ) : null}

      {includesFundraising ? (
        <ComposerSection
          label="Fundraising link"
          hint="Shareable donation page URL for donors, newsletters, and QR codes"
          accent={accent}
          filled={draft.fundraisingLink ? 1 : 0}
        >
          <div style={controlFieldStyle}>
            <label htmlFor="campaign-fundraising-link" style={controlLabelStyle}>
              Giving URL
            </label>
            <input
              id="campaign-fundraising-link"
              type="url"
              value={draft.fundraisingLink ?? ''}
              aria-label="Giving URL"
              placeholder={
                orgUnderstanding
                  ? buildFundraisingLink(orgUnderstanding.orgSlug, draft.name || 'new-campaign')
                  : 'https://mindlight.studio/give/your-org/campaign'
              }
              onChange={(event) => patch({ fundraisingLink: event.target.value || null })}
              style={controlInputStyle}
            />
            <span style={controlHintBlockStyle}>
              Use the hosted Mind Light giving link or paste an existing Stripe / Givebutter link.
            </span>
          </div>
        </ComposerSection>
      ) : null}
    </>
  );
}
