/**
 * Leadership control for using this workspace's Phil prompts and edits to
 * improve Phil.
 *
 * Off unless `phil.training_consent` is explicitly on. The copy says what
 * turning it on allows and that turning it off deletes preference rows already
 * collected for this organization. Staff can see the current value. Only
 * leadership can change it.
 */

import React from 'react';
import { Sparkles } from 'lucide-react';
import { ToggleSwitch } from '../settings/ToggleSwitch';
import { usePhilTrainingConsentSetting } from './usePhilTrainingConsentSetting';

interface PhilTrainingConsentPanelProps {
  nonprofitId: string | null | undefined;
  canEdit: boolean;
}

export function PhilTrainingConsentPanel({ nonprofitId, canEdit }: PhilTrainingConsentPanelProps) {
  const { enabled, select, hasLoaded, loadError, saving } =
    usePhilTrainingConsentSetting(nonprofitId);
  const disabled = !canEdit || !hasLoaded || loadError || saving || !nonprofitId;

  return (
    <section
      style={{ marginBottom: '2.5rem' }}
      aria-labelledby="phil-training-consent-heading"
      data-testid="phil-training-consent"
    >
      <div
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}
      >
        <Sparkles size={16} color="var(--ml-color-accent-gold)" />
        <h4
          id="phil-training-consent-heading"
          style={{
            margin: 0,
            fontSize: '0.95rem',
            fontWeight: 800,
            color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
            letterSpacing: '0.4px',
          }}
        >
          Phil training consent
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
            Let this workspace improve Phil
          </div>
          <p
            style={{
              fontSize: '0.7rem',
              color: 'var(--ml-color-text-muted, #999)',
              lineHeight: 1.55,
              margin: '0.4rem 0 0',
            }}
          >
            When this is on, questions your team asks Phil and the edits people make to Phil&apos;s
            answers may be used to improve Phil. Email addresses, phone numbers, payment ids, and
            donor names are removed before anything is kept. This stays off until leadership turns
            it on. Turning it off stops any future use and deletes the preference rows already
            collected for this organization.
            {loadError
              ? ' The setting could not be loaded, so it stays off and cannot be changed until it loads.'
              : ''}
            {canEdit
              ? ''
              : ' Only leadership can change this. The current setting applies to everyone.'}
          </p>
        </div>
        <ToggleSwitch
          enabled={enabled && !loadError}
          onToggle={() => void select(!enabled)}
          size="small"
          disabled={disabled}
          ariaLabel="Phil training consent"
        />
      </div>
    </section>
  );
}
