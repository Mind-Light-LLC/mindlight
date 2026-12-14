import React, { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { CheckCircle2, ShieldCheck, Smartphone } from 'lucide-react';
import {
  completePhoneVerification,
  resolveVerificationSessionByToken,
  type BeneficiaryConsentGrant,
  type EligibilitySourceProvider,
  type VerifiedEligibilityClaim,
} from '@api';
import { BeneficiaryPhoneConnectStep } from './BeneficiaryPhoneConnectStep';
import styles from './BeneficiaryPhoneApprovalPage.module.css';

type ApprovalStep = 'review' | 'connect' | 'verified';

export function BeneficiaryPhoneApprovalPage(): React.ReactElement {
  const { token = '' } = useParams<{ token: string }>();
  const resolved = useMemo(() => resolveVerificationSessionByToken(token), [token]);

  const [step, setStep] = useState<ApprovalStep>(
    resolved?.session.status === 'verified' ? 'verified' : 'review',
  );
  const [sourceProvider, setSourceProvider] = useState<EligibilitySourceProvider>('plaid_income');
  const [annualIncomeUsd, setAnnualIncomeUsd] = useState<number>(34_000);
  const [householdSize, setHouseholdSize] = useState<number>(3);
  const [householdAttested, setHouseholdAttested] = useState<boolean>(true);
  const [stateCode, setStateCode] = useState<string>('CA');
  const [zipCode, setZipCode] = useState<string>('94538');
  const [shareImmediately, setShareImmediately] = useState<boolean>(true);
  const [mintedClaims, setMintedClaims] = useState<readonly VerifiedEligibilityClaim[]>([]);
  const [mintedGrant, setMintedGrant] = useState<BeneficiaryConsentGrant | null>(null);

  if (!resolved) {
    return (
      <div className={styles.shell} data-testid="beneficiary-approval-invalid">
        <div className={styles.frame}>
          <div className={styles.brandBar}>
            <div className={styles.brandLeft}>
              <span className={styles.philOrb} aria-hidden="true" />
              <span className={styles.brandWordmark}>Mind Light</span>
            </div>
          </div>
          <main className={styles.plate}>
            <span className={styles.eyebrow}>Verification link unavailable</span>
            <h1 className={styles.heading}>This approval link has expired or is invalid.</h1>
            <p className={styles.subcopy}>
              Ask Phil or your sponsoring nonprofit to send a fresh verification link to your phone.
            </p>
          </main>
        </div>
      </div>
    );
  }

  const { session } = resolved;

  const handleComplete = (): void => {
    const result = completePhoneVerification({
      token: session.approvalToken,
      sourceProvider,
      annualIncomeUsd,
      householdSize,
      stateCode,
      zipCode,
      shareImmediately,
    });
    if (!result) return;
    setMintedClaims(result.claims);
    setMintedGrant(result.grant);
    setStep('verified');
  };

  const incomeClaim = mintedClaims.find((c) => c.claimType === 'income_fpl_band');
  const residencyClaim = mintedClaims.find((c) => c.claimType === 'residency_state_zip');

  return (
    <div className={styles.shell} data-testid="beneficiary-phone-approval-page">
      <div className={styles.frame}>
        <header className={styles.brandBar}>
          <div className={styles.brandLeft}>
            <span className={styles.philOrb} aria-hidden="true" />
            <span className={styles.brandWordmark}>Mind Light</span>
          </div>
          <span className={styles.trustBadge}>
            <ShieldCheck size={14} aria-hidden="true" />
            Zero-PII Verified
          </span>
        </header>

        <main className={styles.plate}>
          <div className={styles.stepTrack} aria-label="Verification progress">
            <div
              className={`${styles.stepPill} ${
                step === 'review' ? styles.stepPillActive : styles.stepPillDone
              }`}
            >
              1. Consent
            </div>
            <div
              className={`${styles.stepPill} ${
                step === 'connect'
                  ? styles.stepPillActive
                  : step === 'verified'
                    ? styles.stepPillDone
                    : ''
              }`}
            >
              2. Connect
            </div>
            <div className={`${styles.stepPill} ${step === 'verified' ? styles.stepPillDone : ''}`}>
              3. Verified
            </div>
          </div>

          {step === 'review' ? (
            <>
              <div>
                <div className={styles.eyebrow}>
                  {session.organizationName}
                  {session.phoneLast4 ? ` · Phone ending ${session.phoneLast4}` : ''}
                </div>
                <h1 className={styles.heading}>Verify once for {session.programLabel}</h1>
                <p className={styles.subcopy}>
                  Connect payroll or bank directly with your consent. Reuse your verified proof
                  across any Mind Light program for 180 days without uploading pay stubs again.
                </p>
              </div>

              <div className={styles.claimChips}>
                <span className={styles.claimChip}>Income band (FPL)</span>
                <span className={styles.claimChip}>State &amp; ZIP residency</span>
                <span className={styles.claimChip}>Household size</span>
              </div>

              <div className={styles.zeroPiiBox}>
                <strong>Your privacy guarantee:</strong> Raw pay stubs, bank statements, and SSNs
                are evaluated in memory and immediately discarded. Staff only see signed eligibility
                bands, and you can revoke access in one tap.
              </div>

              <button
                type="button"
                className={styles.primaryBtn}
                data-testid="approval-continue-btn"
                onClick={() => setStep('connect')}
              >
                <Smartphone size={16} aria-hidden="true" />
                Approve &amp; Connect Source
              </button>
            </>
          ) : null}

          {step === 'connect' ? (
            <BeneficiaryPhoneConnectStep
              session={session}
              sourceProvider={sourceProvider}
              annualIncomeUsd={annualIncomeUsd}
              householdSize={householdSize}
              householdAttested={householdAttested}
              stateCode={stateCode}
              zipCode={zipCode}
              shareImmediately={shareImmediately}
              onSelectSource={setSourceProvider}
              onChangeIncome={setAnnualIncomeUsd}
              onChangeHouseholdSize={setHouseholdSize}
              onChangeHouseholdAttested={setHouseholdAttested}
              onChangeStateCode={setStateCode}
              onChangeZipCode={setZipCode}
              onChangeShareImmediately={setShareImmediately}
              onComplete={handleComplete}
              onBack={() => setStep('review')}
            />
          ) : null}

          {step === 'verified' ? (
            <>
              <div>
                <div className={styles.eyebrow}>Verified once · Reusable everywhere</div>
                <h1 className={styles.heading}>You are verified</h1>
                <p className={styles.subcopy}>
                  Phil has updated your benefits profile. Your raw source data was discarded and
                  only your signed eligibility bands are saved.
                </p>
              </div>

              <div className={styles.walletCard} data-testid="verified-wallet-card">
                <div className={styles.walletHeader}>
                  <span className={styles.walletTitle}>Mind Light Verified Proof</span>
                  <span className={styles.walletVerifiedPill}>
                    <CheckCircle2 size={12} style={{ marginRight: 4, verticalAlign: -2 }} />
                    Active 180d
                  </span>
                </div>
                <div className={styles.walletClaims}>
                  <div className={styles.walletClaimBox}>
                    <div className={styles.walletClaimLabel}>Income Band</div>
                    <div className={styles.walletClaimVal}>
                      {incomeClaim?.claimValue ?? '<= 138% FPL'}
                    </div>
                  </div>
                  <div className={styles.walletClaimBox}>
                    <div className={styles.walletClaimLabel}>Residency</div>
                    <div className={styles.walletClaimVal}>
                      {residencyClaim?.claimValue ?? 'CA 94538'}
                    </div>
                  </div>
                </div>
                <div className={styles.receiptRow}>
                  <span>{incomeClaim?.sourceLabel ?? 'Argyle Payroll Direct'}</span>
                  <span>
                    {(incomeClaim?.provenanceReceiptHash ?? 'sha256:verified').slice(0, 18)}
                  </span>
                </div>
              </div>

              {mintedGrant ? (
                <div className={styles.zeroPiiBox} data-testid="verified-share-confirmation">
                  <strong>Shared with {mintedGrant.recipientNonprofitName}:</strong>{' '}
                  {mintedGrant.programLabel} received your signed eligibility proof with zero raw
                  pay stubs attached.
                </div>
              ) : null}
            </>
          ) : null}
        </main>

        <footer className={styles.footerNote}>
          Protected by Mind Light Zero-PII RLS · Never visible to donors, funders, or board seats.
        </footer>
      </div>
    </div>
  );
}
