/**
 * The customer-facing control for automated quality review of Phil
 * conversations.
 *
 * WHY THE COPY IS THIS BLUNT. Mind Light stores every Phil turn verbatim and
 * sends a sample of question-and-answer pairs to a model provider to be scored.
 * That was true for months and appeared in no customer-facing surface. A toggle
 * labelled "Improve Phil" would have kept it that way. The description below
 * says what the data is, where it goes, and what it is not used for, because the
 * point of this panel is the disclosure at least as much as the switch.
 *
 * WHAT A READER MUST NOT ASSUME. Turning this off does not delete stored turns
 * and does not stop Phil sending your prompt to a model provider to answer you
 * in the first place. It stops the separate, after-the-fact review pass. Say so
 * on the surface; do not let a reader infer more than the mechanism does.
 *
 * Leadership-only, matching `PhilAutonomyPanel`: this is an org-wide setting and
 * the current value applies to everyone regardless of who can change it.
 */

import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { ToggleSwitch } from '../settings/ToggleSwitch';
import { usePhilQualityReviewSetting } from './usePhilQualityReviewSetting';

interface PhilQualityReviewPanelProps {
  nonprofitId: string | null | undefined;
  canEdit: boolean;
  confidentialModeActive?: boolean;
}

export function PhilQualityReviewPanel({
  nonprofitId,
  canEdit,
  confidentialModeActive,
}: PhilQualityReviewPanelProps) {
  const {
    enabled,
    confidentialModeActive: hookConfidentialModeActive,
    select,
    hasLoaded,
    saving,
  } = usePhilQualityReviewSetting(nonprofitId);
  const isConfidentialLocked = confidentialModeActive ?? hookConfidentialModeActive;
  const effectiveEnabled = isConfidentialLocked ? false : enabled;
  const disabled = isConfidentialLocked || !canEdit || !hasLoaded || saving || !nonprofitId;

  return (
    <section style={{ marginBottom: '2.5rem' }} aria-labelledby="phil-quality-review-heading">
      <div
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}
      >
        <ShieldCheck size={16} color="var(--ml-color-accent-gold)" />
        <h4
          id="phil-quality-review-heading"
          style={{
            margin: 0,
            fontSize: '0.95rem',
            fontWeight: 800,
            color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
            letterSpacing: '0.4px',
          }}
        >
          Phil quality review
        </h4>
      </div>
      <div
        style={{
          padding: '1.25rem',
          background: 'var(--ml-color-surface-card, #fff)',
          border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
          borderRadius: '16px',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '1.5rem',
          maxWidth: '760px',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '0.8rem',
              fontWeight: 700,
              color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
            }}
          >
            Let us score Phil&apos;s answers
          </div>
          <p
            style={{
              fontSize: '0.7rem',
              color: 'var(--ml-color-text-muted, #999)',
              lineHeight: 1.55,
              margin: '0.4rem 0 0',
            }}
          >
            When this is on, a sample of the questions your team asks Phil and the answers it gives
            is sent to a model provider that scores how good the answer was. We use those scores to
            find where Phil is wrong. They are not used to train a model. Turning this off stops the
            review for this workspace. It does not delete turns already stored, and it does not
            change what Phil sends to answer you in the first place.
            {canEdit
              ? ''
              : ' Only leadership can change this. The current setting applies to everyone.'}
          </p>
          {isConfidentialLocked && (
            <p
              style={{
                fontSize: '0.7rem',
                fontWeight: 600,
                color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                lineHeight: 1.5,
                margin: '0.5rem 0 0',
              }}
            >
              Phil quality review is forced off by database policy while Confidential / HIPAA Mode
              is enabled.
            </p>
          )}
        </div>
        <ToggleSwitch
          enabled={effectiveEnabled}
          onToggle={() => void select(!effectiveEnabled)}
          size="small"
          disabled={disabled}
          ariaLabel="Phil quality review"
        />
      </div>
    </section>
  );
}
