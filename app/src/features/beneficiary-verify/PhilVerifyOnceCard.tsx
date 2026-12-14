import React, { useState } from 'react';
import { CheckCircle2, ExternalLink, ShieldCheck, Smartphone } from 'lucide-react';
import {
  createPhoneVerificationSession,
  loadBeneficiaryVerificationWallet,
  revokeBeneficiaryConsentGrant,
  type BeneficiaryVerificationWalletState,
  type EligibilityTriggerMode,
  type EligibilityVerificationSession,
} from '@api';
import styles from './PhilVerifyOnceCard.module.css';

/**
 * Inline preview cap on the verify wallet card; overflow count is rendered as a "+N more" pill
 * and the full reusable claim set is inspected via the phone approval wallet link.
 */
const MAX_PREVIEW_CLAIMS = 4;

export interface PhilVerifyOnceCardProps {
  readonly scopeId: string;
  readonly organizationName?: string;
  readonly defaultProgramLabel?: string;
  readonly triggerMode?: EligibilityTriggerMode;
  readonly onNotify?: (message: string) => void;
}

export function PhilVerifyOnceCard({
  scopeId,
  organizationName = 'Bright Harbor Community',
  defaultProgramLabel = 'Market Choice Pantry & Utility Relief',
  triggerMode = 'beneficiary_phil',
  onNotify,
}: PhilVerifyOnceCardProps): React.ReactElement {
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  const [programLabel, setProgramLabel] = useState<string>(defaultProgramLabel);
  const [busy, setBusy] = useState<boolean>(false);
  const [latestSession, setLatestSession] = useState<EligibilityVerificationSession | null>(null);
  const [wallet, setWallet] = useState<BeneficiaryVerificationWalletState>(() =>
    loadBeneficiaryVerificationWallet(scopeId),
  );

  const isStaffMode = triggerMode === 'nonprofit_phil';

  const handleSendLink = async (): Promise<void> => {
    setBusy(true);
    try {
      const session = await createPhoneVerificationSession({
        scopeId,
        programLabel: programLabel.trim() || defaultProgramLabel,
        organizationName,
        triggerMode,
        phoneNumber,
      });
      setLatestSession(session);
      setWallet(loadBeneficiaryVerificationWallet(scopeId));
      onNotify?.(
        session.phoneLast4
          ? `Approval link sent to phone ending in ${session.phoneLast4}.`
          : 'Mind Light approval link generated and ready to open.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = (grantId: string): void => {
    const updated = revokeBeneficiaryConsentGrant(scopeId, grantId);
    setWallet(updated);
    onNotify?.('Eligibility share revoked immediately.');
  };

  const handleCopyLink = (): void => {
    if (!latestSession) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(latestSession.approvalUrl);
    }
    onNotify?.('Approval link copied to clipboard.');
  };

  const activeClaims = wallet.claims.filter((c) => !c.revokedAtIso);
  const activeGrants = wallet.grants.filter((g) => g.status === 'active');

  return (
    <section
      className={styles.card}
      data-testid="phil-verify-once-card"
      aria-label="Phil Verify Once Eligibility"
    >
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <span className={styles.philOrb} aria-hidden="true" />
          <div>
            <h3 className={styles.title}>
              {isStaffMode
                ? 'Send source-verified eligibility link via Phil'
                : 'Verify once with Phil · Instant phone approval link'}
            </h3>
            <p className={styles.sub}>
              {isStaffMode
                ? 'Text an applicant a Mind Light approval link. Receive signed income and residency bands with zero pay stubs.'
                : 'Click Verify to send a Mind Light approval link straight to your phone. Reuse your signed proof across any program for 180 days.'}
            </p>
          </div>
        </div>
        <span className={styles.badge}>
          <ShieldCheck size={13} aria-hidden="true" />
          {activeClaims.length > 0 ? `${activeClaims.length} Verified Claims` : 'Zero-PII Pipe'}
        </span>
      </div>

      <div className={styles.formRow}>
        <label className={styles.field}>
          <span>{isStaffMode ? 'Applicant mobile number' : 'Your mobile number'}</span>
          <input
            type="tel"
            className={styles.input}
            data-testid="phil-verify-phone-input"
            placeholder="(415) 555-4821"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span>Program</span>
          <input
            type="text"
            className={styles.input}
            data-testid="phil-verify-program-input"
            value={programLabel}
            onChange={(e) => setProgramLabel(e.target.value)}
          />
        </label>
        <button
          type="button"
          className={styles.verifyBtn}
          data-testid="phil-verify-send-btn"
          disabled={busy}
          onClick={() => void handleSendLink()}
        >
          <Smartphone size={15} aria-hidden="true" />
          {busy ? 'Sending...' : isStaffMode ? 'Send Verify Link' : 'Verify on Phone'}
        </button>
      </div>

      {latestSession ? (
        <div className={styles.linkBanner} data-testid="phil-verify-link-banner">
          <div className={styles.linkMeta}>
            <strong>Approval link ready</strong>
            {latestSession.phoneLast4 ? ` · Sent to phone ending ${latestSession.phoneLast4}` : ''}
            <div>{latestSession.approvalUrl}</div>
          </div>
          <div className={styles.linkActions}>
            <a
              href={`/verify/eligibility/${encodeURIComponent(latestSession.approvalToken)}`}
              target="_blank"
              rel="noreferrer"
              className={styles.openLink}
              data-testid="phil-verify-open-link"
            >
              Open Approval Link
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <button type="button" className={styles.copyBtn} onClick={handleCopyLink}>
              Copy Link
            </button>
          </div>
        </div>
      ) : null}

      {activeClaims.length > 0 ? (
        <div className={styles.claimsStrip} data-testid="phil-verified-claims-strip">
          {activeClaims.slice(0, MAX_PREVIEW_CLAIMS).map((claim) => (
            <span key={claim.id} className={styles.claimPill}>
              <CheckCircle2 size={12} aria-hidden="true" />
              {claim.claimValue} · {claim.sourceLabel}
            </span>
          ))}
          {activeClaims.length > MAX_PREVIEW_CLAIMS ? (
            <span className={styles.claimPill}>
              +{activeClaims.length - MAX_PREVIEW_CLAIMS} more verified
            </span>
          ) : null}
        </div>
      ) : null}

      {activeGrants.map((grant) => (
        <div key={grant.id} className={styles.grantRow} data-testid="phil-active-consent-grant">
          <span>
            Shared with <strong>{grant.recipientNonprofitName}</strong> ({grant.programLabel})
          </span>
          <button type="button" className={styles.revokeBtn} onClick={() => handleRevoke(grant.id)}>
            Revoke
          </button>
        </div>
      ))}
    </section>
  );
}
