import React from 'react';
import { Link } from 'react-router';
import { ArrowRight, Link2 } from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import GoogleLogo from '@components/ui/GoogleLogo';
import { PRIVACY_POLICY_ROUTE, TERMS_ROUTE } from '@lib/legal/legalVersions';
import { ROLE_DOOR_DESCRIPTORS, type RoleDoorKind } from './accountTypeDoor';
import type { ParticipationPreset } from './participationPreset';
import { useStakeholderSignIn } from './useStakeholderSignIn';
import styles from './createAccountDoors.module.css';

export interface StakeholderSignInPanelProps {
  door: RoleDoorKind | null;
  initialInviteToken: string | null;
  participation: ParticipationPreset | null;
  onSignedIn: (userId: string) => void;
  onChangeRole?: () => void;
}

const ROLE_EMAIL_PLACEHOLDER: Readonly<Record<RoleDoorKind, string>> = {
  nonprofit: 'you@organization.org',
  board: 'you@organization.org',
  foundation: 'you@foundation.org',
  corporate: 'you@company.com',
  donor: 'you@example.com',
  beneficiary: 'you@example.com',
};

const ROLE_TRUST_NOTE: Readonly<Record<RoleDoorKind, string>> = {
  nonprofit:
    'No password to remember. Nobody is turned away: ownership, billing, and publishing simply unlock after verification.',
  board:
    'No password to remember. You will connect to your board workspace or partner invite right after sign-in.',
  foundation:
    'No password to remember. Your fund workspace stays separate until you link partner nonprofits.',
  corporate:
    'No password to remember. Set up your company matching pool and partner connections next.',
  donor:
    'No password to remember. One account keeps your giving and volunteering across every nonprofit you support.',
  beneficiary:
    'No password to remember. Your personal details stay encrypted and are only shared with programs you connect with.',
};

const StakeholderSignInPanel = ({
  door,
  initialInviteToken,
  participation,
  onSignedIn,
  onChangeRole,
}: StakeholderSignInPanelProps) => {
  const state = useStakeholderSignIn({ door, initialInviteToken, participation, onSignedIn });
  const { busy, errorMessage, otpSent } = state;
  const checkboxId = `stakeholder-assent-${door ?? 'any'}`;
  const emailPlaceholder = door ? ROLE_EMAIL_PLACEHOLDER[door] : 'you@organization.org';
  const trustNote = door ? ROLE_TRUST_NOTE[door] : null;

  return (
    <div data-testid="stakeholder-sign-in-panel">
      {errorMessage ? (
        <p className={styles.errorBanner} role="alert" data-testid="stakeholder-onboarding-error">
          {errorMessage}
        </p>
      ) : null}

      {!otpSent ? (
        <div className={styles.signInStack}>
          <form onSubmit={state.handleSendOtp} className={styles.formGrid} noValidate>
            <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
              <label htmlFor="stakeholder-email-input" className={styles.fieldLabel}>
                Email address
              </label>
              <input
                id="stakeholder-email-input"
                type="email"
                autoComplete="email"
                className={styles.fieldInput}
                placeholder={emailPlaceholder}
                value={state.email}
                disabled={busy}
                onChange={(e) => state.setEmail(e.target.value)}
              />
            </div>

            <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
              <label htmlFor="stakeholder-phone-input" className={styles.fieldLabel}>
                Mobile number
              </label>
              <input
                id="stakeholder-phone-input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                className={styles.fieldInput}
                placeholder="(510) 555-0134"
                aria-describedby="stakeholder-phone-hint"
                value={state.phone}
                disabled={busy}
                data-testid="stakeholder-phone-input"
                onChange={(e) => state.setPhone(e.target.value)}
              />
              <p id="stakeholder-phone-hint" className={styles.participationHint}>
                We keep both your email and phone on file for account security and Phil updates.
              </p>
            </div>

            <div className={styles.fieldFull}>
              <button
                type="submit"
                className={`${styles.goldBtn} ${styles.btnFullWidth}`}
                disabled={busy}
                data-testid="stakeholder-send-otp-btn"
              >
                {busy ? 'Sending code...' : 'Send verification code'}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>

            <div className={`${styles.assentRow} ${styles.fieldFull}`}>
              <Checkbox
                id={checkboxId}
                checked={state.assentChecked}
                disabled={busy}
                data-testid="stakeholder-assent-checkbox"
                onChange={(e) => state.setAssentChecked(e.target.checked)}
              />
              <label htmlFor={checkboxId} className={styles.assentLabel}>
                I agree to the{' '}
                <Link
                  to={TERMS_ROUTE}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.inlineLink}
                >
                  Terms of Service
                </Link>{' '}
                and{' '}
                <Link
                  to={PRIVACY_POLICY_ROUTE}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.inlineLink}
                >
                  Privacy Policy
                </Link>
                .
              </label>
            </div>
          </form>

          <div className={styles.orDivider} role="separator" aria-label="or">
            <span>or</span>
          </div>

          <button
            type="button"
            className={styles.googleBtn}
            disabled={busy}
            onClick={() => void state.handleGoogle()}
            data-testid="stakeholder-google-btn"
          >
            <GoogleLogo size={18} />
            Continue with Google
          </button>

          {trustNote || onChangeRole ? (
            <div className={styles.trustFooterRow}>
              {trustNote ? (
                <p className={styles.trustNote} data-testid="stakeholder-trust-note">
                  {trustNote}
                </p>
              ) : null}
              {onChangeRole ? (
                <button
                  type="button"
                  className={styles.textBackBtn}
                  disabled={busy}
                  onClick={onChangeRole}
                  data-testid="stakeholder-change-role-btn"
                >
                  Change role
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <form onSubmit={state.handleVerifyOtp} className={styles.formGrid} noValidate>
          <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
            <label htmlFor="stakeholder-otp-input" className={styles.fieldLabel}>
              6-digit verification code sent to {state.destination}
            </label>
            <input
              id="stakeholder-otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              className={styles.fieldInput}
              placeholder="123456"
              value={state.otpCode}
              disabled={busy}
              onChange={(e) => state.setOtpCode(e.target.value)}
            />
          </div>
          <div className={`${styles.actionRow} ${styles.fieldFull}`}>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={busy}
              onClick={state.resetOtpEmail}
            >
              Use a different email
            </button>
            <button
              type="submit"
              className={styles.goldBtn}
              disabled={busy}
              data-testid="stakeholder-verify-otp-btn"
            >
              {busy ? 'Verifying...' : 'Verify and continue'}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export interface StakeholderSignInCardProps {
  door: RoleDoorKind;
  inviteToken: string | null;
  participation: ParticipationPreset | null;
  onSignedIn: (userId: string) => void;
  onChangeRole: () => void;
}

export const StakeholderSignInCard = ({
  door,
  inviteToken,
  participation,
  onSignedIn,
  onChangeRole,
}: StakeholderSignInCardProps) => {
  const descriptor = ROLE_DOOR_DESCRIPTORS[door];
  return (
    <section
      className={styles.stepPanel}
      aria-label={`${descriptor.label} sign in`}
      data-testid="fast-stakeholder-onboarding-step"
    >
      <div className={styles.stepHeader}>
        <div>
          <h2 className={styles.stepHeadline}>{descriptor.headline}</h2>
          <p className={styles.stepSummary}>{descriptor.summary}</p>
        </div>
        {inviteToken ? (
          <span className={styles.inviteBadge} data-testid="invite-link-detected-badge">
            <Link2 size={13} aria-hidden="true" />
            Partner invite attached
          </span>
        ) : null}
      </div>
      <StakeholderSignInPanel
        door={door}
        initialInviteToken={inviteToken}
        participation={participation}
        onSignedIn={onSignedIn}
        onChangeRole={onChangeRole}
      />
    </section>
  );
};

export default StakeholderSignInPanel;
