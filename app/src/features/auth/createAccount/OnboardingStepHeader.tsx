import React from 'react';
import { Check } from 'lucide-react';
import { Link } from 'react-router';
import { PRIVACY_POLICY_ROUTE, TERMS_ROUTE } from '@lib/legal/legalVersions';
import styles from './createAccountDoors.module.css';

export type OnboardingStepKey = 'role' | 'signin' | 'workspace';

export function getOnboardingStepCopy(params: {
  currentStep: OnboardingStepKey;
  roleLabel: string;
  showingExistingHubOnly: boolean;
}): { title: string; subtitle: string } {
  const { currentStep, roleLabel, showingExistingHubOnly } = params;
  if (currentStep === 'role') {
    return {
      title: 'Welcome to Mind Light',
      subtitle:
        'One network for everyone in the social benefit sphere: nonprofits, foundations, companies, donors, volunteers, and the people they serve.',
    };
  }
  if (currentStep === 'signin') {
    return {
      title: `Sign in as ${roleLabel}`,
      subtitle:
        'Verify your identity next, then confirm how you want to connect to your workspace.',
    };
  }
  return {
    title: showingExistingHubOnly ? 'Choose your workspace' : 'Connect your workspace',
    subtitle: 'Confirm your organization, role, and workspace details before you begin.',
  };
}

const STEPS: ReadonlyArray<{ key: OnboardingStepKey; label: string }> = [
  { key: 'role', label: 'Your role' },
  { key: 'signin', label: 'Sign in' },
  { key: 'workspace', label: 'Your workspace' },
];

export interface OnboardingStepHeaderProps {
  currentStep: OnboardingStepKey;
  signedInEmail?: string | null;
  onSelectStep?: (step: OnboardingStepKey) => void;
  onSignOut?: () => void;
  signingOut?: boolean;
}

const STEP_INDEX: Readonly<Record<OnboardingStepKey, number>> = {
  role: 0,
  signin: 1,
  workspace: 2,
};

const OnboardingStepHeader = ({
  currentStep,
  signedInEmail,
  onSelectStep,
  onSignOut,
  signingOut = false,
}: OnboardingStepHeaderProps) => {
  const activeIdx = STEP_INDEX[currentStep];

  return (
    <header className={styles.stepperBar} data-testid="onboarding-step-header">
      <Link to="/" className={styles.brandMark} aria-label="Mind Light">
        <img src="/images/mind-light-logo.svg" alt="Mind Light" className={styles.brandWordmark} />
      </Link>

      <nav className={styles.stepperNav} aria-label="Account setup steps">
        <ol className={styles.stepperList}>
          {STEPS.map((step, idx) => {
            const isCompleted = idx < activeIdx;
            const isActive = idx === activeIdx;
            const canClick = isCompleted && Boolean(onSelectStep);
            const stateClass = isActive
              ? styles.stepperItemActive
              : isCompleted
                ? styles.stepperItemDone
                : styles.stepperItemUpcoming;
            return (
              <li
                key={step.key}
                className={`${styles.stepperItem} ${stateClass}`}
                aria-current={isActive ? 'step' : undefined}
                data-testid={`onboarding-step-${step.key}`}
                data-step-state={isActive ? 'active' : isCompleted ? 'done' : 'upcoming'}
              >
                <span className={styles.stepperTrack} aria-hidden="true" />
                {canClick ? (
                  <button
                    type="button"
                    className={styles.stepperLabelBtn}
                    onClick={() => onSelectStep?.(step.key)}
                  >
                    <Check size={12} strokeWidth={2.6} aria-hidden="true" />
                    {step.label}
                  </button>
                ) : (
                  <span className={styles.stepperLabel}>
                    {isCompleted ? <Check size={12} strokeWidth={2.6} aria-hidden="true" /> : null}
                    {step.label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      <div className={styles.stepperActions}>
        {signedInEmail ? (
          <>
            <span className={styles.signedInChip} data-testid="onboarding-signed-in-email">
              {signedInEmail}
            </span>
            {onSignOut ? (
              <button
                type="button"
                className={styles.signOutLink}
                disabled={signingOut}
                onClick={onSignOut}
                data-testid="onboarding-sign-out-btn"
              >
                {signingOut ? 'Signing out...' : 'Switch account'}
              </button>
            ) : null}
          </>
        ) : (
          <Link to="/login" className={styles.signInLink}>
            Already have an account? Sign in
          </Link>
        )}
      </div>
    </header>
  );
};

export const OnboardingFooter = () => (
  <footer className={styles.pageFooter} data-testid="onboarding-footer">
    <img
      src="/images/mind-light-mark-clean.svg"
      alt="Mind Light lighthouse"
      className={styles.footerLighthouse}
    />
    <p className={styles.footerEntity}>Mind Light PBC</p>
    <nav className={styles.footerLinks} aria-label="Legal and policy links">
      <Link to={PRIVACY_POLICY_ROUTE} className={styles.footerLink}>
        Privacy
      </Link>
      <span aria-hidden="true">·</span>
      <Link to={TERMS_ROUTE} className={styles.footerLink}>
        Terms
      </Link>
      <span aria-hidden="true">·</span>
      <Link to="/privacy" className={styles.footerLink}>
        Data Policy
      </Link>
    </nav>
  </footer>
);

export default OnboardingStepHeader;
