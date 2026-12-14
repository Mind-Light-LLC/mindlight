import React, { useState } from 'react';
import { ArrowRight, Link2 } from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import type { NonNonprofitRoleDoorKind } from './accountTypeDoor';
import type { ParticipationKey, ParticipationPreset } from './participationPreset';
import { useFastStakeholderOnboarding } from './useFastStakeholderOnboarding';
import styles from './createAccountDoors.module.css';

const PARTICIPATION_OPTIONS: ReadonlyArray<{
  key: ParticipationKey;
  title: string;
  blurb: string;
}> = [
  {
    key: 'donor',
    title: 'Give.',
    blurb: 'Gifts, receipts for tax time, and what your giving did.',
  },
  { key: 'volunteer', title: 'Volunteer.', blurb: 'Shifts, hours that count, and certificates.' },
];

export interface FastStakeholderOnboardingStepProps {
  door: NonNonprofitRoleDoorKind;
  userId: string;
  initialInviteToken: string | null;
  initialParticipation: ParticipationPreset | null;
  onProvisioned: (landingPath: '/dashboard' | '/onboarding') => void;
}

const FastStakeholderOnboardingStep = ({
  door,
  userId,
  initialInviteToken,
  initialParticipation,
  onProvisioned,
}: FastStakeholderOnboardingStepProps) => {
  const state = useFastStakeholderOnboarding({
    door,
    userId,
    initialInviteToken,
    initialParticipation,
    onProvisioned,
  });
  const { option, busy, errorMessage } = state;
  const [connectionMode, setConnectionMode] = useState<'standalone' | 'invite'>(() =>
    initialInviteToken ? 'invite' : 'standalone',
  );
  const showConnectionChoices = door !== 'donor';
  const activeParticipationSummary =
    door === 'donor'
      ? [
          state.participation.donor ? 'Give' : null,
          state.participation.volunteer ? 'Volunteer' : null,
        ]
          .filter(Boolean)
          .join(' + ') || 'Choose how you take part'
      : option.descriptor.label;
  const connectionSummary = state.inviteToken.trim()
    ? 'Linked via partner invite token'
    : door === 'beneficiary'
      ? 'Personal support workspace (encrypted, shared only with programs you connect)'
      : door === 'donor'
        ? 'Personal ledger (connect to nonprofits anytime)'
        : 'Standalone workspace (link partner nonprofits anytime)';

  return (
    <section
      className={styles.stepPanel}
      aria-label={`${option.descriptor.label} setup`}
      data-testid="fast-stakeholder-onboarding-step"
    >
      <div className={styles.stepHeader}>
        <div>
          <h2 className={styles.stepHeadline}>{option.descriptor.headline}</h2>
          <p className={styles.stepSummary}>{option.descriptor.summary}</p>
        </div>
        {initialInviteToken ? (
          <span className={styles.inviteBadge} data-testid="invite-link-detected-badge">
            <Link2 size={13} aria-hidden="true" />
            Partner invite attached
          </span>
        ) : null}
      </div>

      {errorMessage ? (
        <p className={styles.errorBanner} role="alert" data-testid="stakeholder-onboarding-error">
          {errorMessage}
        </p>
      ) : null}

      <form onSubmit={state.handleProvision} className={styles.formGrid} noValidate>
        {showConnectionChoices ? (
          <div
            className={`${styles.connectionChoiceGrid} ${styles.fieldFull}`}
            role="radiogroup"
            aria-label="How do you want to connect your workspace?"
          >
            <button
              type="button"
              role="radio"
              aria-checked={connectionMode === 'standalone'}
              data-testid="workspace-connect-standalone"
              className={`${styles.connectionChoiceCard} ${connectionMode === 'standalone' ? styles.connectionChoiceSelected : ''}`}
              onClick={() => setConnectionMode('standalone')}
            >
              <span className={styles.connectionChoiceTitle}>
                {door === 'beneficiary'
                  ? 'Open my support workspace first'
                  : 'Open my own workspace first'}
              </span>
              <span className={styles.connectionChoiceBlurb}>
                {door === 'beneficiary'
                  ? 'Start your private space and connect with local programs anytime.'
                  : 'Set up your space now and link partner nonprofits whenever you are ready.'}
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={connectionMode === 'invite'}
              data-testid="workspace-connect-invite"
              className={`${styles.connectionChoiceCard} ${connectionMode === 'invite' ? styles.connectionChoiceSelected : ''}`}
              onClick={() => setConnectionMode('invite')}
            >
              <span className={styles.connectionChoiceTitle}>
                {door === 'beneficiary'
                  ? 'Connect a program invite'
                  : 'Connect to a partner nonprofit'}
              </span>
              <span className={styles.connectionChoiceBlurb}>
                {door === 'beneficiary'
                  ? 'Attach the invite token a community organization gave you.'
                  : 'Paste a nonprofit partner invite token to connect immediately.'}
              </span>
            </button>
          </div>
        ) : null}
        <div className={`${styles.fieldGroup} ${door === 'corporate' ? '' : styles.fieldFull}`}>
          <label htmlFor="stakeholder-display-name" className={styles.fieldLabel}>
            {option.displayNameLabel}
          </label>
          <input
            id="stakeholder-display-name"
            type="text"
            className={styles.fieldInput}
            placeholder={option.displayNamePlaceholder}
            value={state.displayName}
            disabled={busy}
            onChange={(e) => state.setDisplayName(e.target.value)}
          />
        </div>
        {door === 'corporate' ? (
          <div className={styles.fieldGroup}>
            <label htmlFor="stakeholder-annual-cap" className={styles.fieldLabel}>
              Annual matching pool in USD (optional)
            </label>
            <input
              id="stakeholder-annual-cap"
              type="text"
              inputMode="decimal"
              className={styles.fieldInput}
              placeholder="50000"
              value={state.annualPoolDollars}
              disabled={busy}
              onChange={(e) => state.setAnnualPoolDollars(e.target.value)}
            />
          </div>
        ) : null}
        {door === 'donor' ? (
          <fieldset
            className={`${styles.participationSet} ${styles.fieldFull}`}
            data-testid="donor-participation"
          >
            <legend className={styles.fieldLabel}>How would you like to take part?</legend>
            <p className={styles.participationHint}>Choose one, or both.</p>
            {PARTICIPATION_OPTIONS.map((choice) => {
              const choiceId = `stakeholder-participation-${choice.key}`;
              return (
                <div key={choice.key} className={styles.assentRow}>
                  <Checkbox
                    id={choiceId}
                    checked={state.participation[choice.key]}
                    disabled={busy}
                    aria-label={choice.title}
                    data-testid={choiceId}
                    onChange={() => state.toggleParticipation(choice.key)}
                  />
                  <label htmlFor={choiceId} className={styles.assentLabel}>
                    <strong>{choice.title}</strong> {choice.blurb}
                  </label>
                </div>
              );
            })}
          </fieldset>
        ) : null}
        <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
          <label htmlFor="stakeholder-invite-token" className={styles.fieldLabel}>
            Partner invite token (optional)
          </label>
          <input
            id="stakeholder-invite-token"
            type="text"
            className={styles.fieldInput}
            placeholder="Paste a nonprofit invite token if you received one"
            value={state.inviteToken}
            disabled={busy}
            onChange={(e) => state.setInviteToken(e.target.value)}
          />
        </div>
        <div
          className={`${styles.confirmationCard} ${styles.fieldFull}`}
          data-testid="workspace-entry-confirmation"
        >
          <span className={styles.confirmationEyebrow}>Entering as</span>
          <div className={styles.confirmationRow}>
            <span>
              <strong>{activeParticipationSummary}</strong>
              {state.displayName.trim() ? ` · ${state.displayName.trim()}` : ''}
            </span>
            <span className={styles.confirmationMeta}>{connectionSummary}</span>
          </div>
        </div>
        <div className={`${styles.actionRow} ${styles.fieldFull}`}>
          <button
            type="submit"
            className={styles.goldBtn}
            disabled={busy}
            data-testid="stakeholder-provision-submit-btn"
          >
            {busy ? 'Opening workspace...' : option.descriptor.ctaLabel}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </form>
    </section>
  );
};

export default FastStakeholderOnboardingStep;
