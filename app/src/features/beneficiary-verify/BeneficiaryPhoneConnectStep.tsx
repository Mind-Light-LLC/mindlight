import React from 'react';
import { Lock } from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import type { EligibilitySourceProvider, EligibilityVerificationSession } from '@api';
import styles from './BeneficiaryPhoneApprovalPage.module.css';

const SOURCE_OPTIONS: ReadonlyArray<{
  readonly id: EligibilitySourceProvider;
  readonly title: string;
  readonly desc: string;
  readonly tag: string;
}> = [
  {
    id: 'plaid_income',
    title: 'Plaid Income, Identity & Balances',
    desc: 'Verify payroll or bank income, CA residency, and liquid asset band in one tap',
    tag: 'Recommended',
  },
  {
    id: 'argyle_payroll',
    title: 'Direct Payroll (Optional)',
    desc: 'Direct employer pay-stub verification for W-2 payroll providers',
    tag: 'Payroll',
  },
];

export interface BeneficiaryPhoneConnectStepProps {
  readonly session: EligibilityVerificationSession;
  readonly sourceProvider: EligibilitySourceProvider;
  readonly annualIncomeUsd: number;
  readonly householdSize: number;
  readonly householdAttested: boolean;
  readonly stateCode: string;
  readonly zipCode: string;
  readonly shareImmediately: boolean;
  readonly onSelectSource: (source: EligibilitySourceProvider) => void;
  readonly onChangeIncome: (incomeUsd: number) => void;
  readonly onChangeHouseholdSize: (size: number) => void;
  readonly onChangeHouseholdAttested: (checked: boolean) => void;
  readonly onChangeStateCode: (code: string) => void;
  readonly onChangeZipCode: (zip: string) => void;
  readonly onChangeShareImmediately: (checked: boolean) => void;
  readonly onComplete: () => void;
  readonly onBack: () => void;
}

export function BeneficiaryPhoneConnectStep({
  session,
  sourceProvider,
  annualIncomeUsd,
  householdSize,
  householdAttested,
  stateCode,
  zipCode,
  shareImmediately,
  onSelectSource,
  onChangeIncome,
  onChangeHouseholdSize,
  onChangeHouseholdAttested,
  onChangeStateCode,
  onChangeZipCode,
  onChangeShareImmediately,
  onComplete,
  onBack,
}: BeneficiaryPhoneConnectStepProps): React.ReactElement {
  return (
    <>
      <div>
        <div className={styles.eyebrow}>Direct Source Verification</div>
        <h1 className={styles.heading}>Choose how to verify</h1>
        <p className={styles.subcopy}>
          Pick a verified source below. Mind Light signs your eligibility band and discards the raw
          source data right away.
        </p>
      </div>

      <div className={styles.sourceList} role="radiogroup" aria-label="Verification source">
        {SOURCE_OPTIONS.map((opt) => {
          const selected = opt.id === sourceProvider;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={selected}
              data-testid={`source-option-${opt.id}`}
              className={`${styles.sourceCard} ${selected ? styles.sourceCardSelected : ''}`}
              onClick={() => onSelectSource(opt.id)}
            >
              <div>
                <div className={styles.sourceTitle}>{opt.title}</div>
                <div className={styles.sourceDesc}>{opt.desc}</div>
              </div>
              <span className={styles.sourceTag}>{opt.tag}</span>
            </button>
          );
        })}
      </div>

      <div className={styles.fieldGrid}>
        <label className={styles.field}>
          <span>Annual Income (USD)</span>
          <input
            type="number"
            min={0}
            step={500}
            className={styles.input}
            data-testid="verify-income-input"
            value={annualIncomeUsd}
            onChange={(e) => onChangeIncome(Math.max(0, Number(e.target.value) || 0))}
          />
        </label>
        <label className={styles.field}>
          <span>Household Size</span>
          <input
            type="number"
            min={1}
            max={12}
            className={styles.input}
            data-testid="verify-household-input"
            value={householdSize}
            onChange={(e) => onChangeHouseholdSize(Math.max(1, Number(e.target.value) || 1))}
          />
        </label>
        <label className={styles.field}>
          <span>State</span>
          <input
            type="text"
            maxLength={2}
            className={styles.input}
            data-testid="verify-state-input"
            value={stateCode}
            onChange={(e) => onChangeStateCode(e.target.value.toUpperCase())}
          />
        </label>
        <label className={styles.field}>
          <span>ZIP Code</span>
          <input
            type="text"
            maxLength={5}
            className={styles.input}
            data-testid="verify-zip-input"
            value={zipCode}
            onChange={(e) => onChangeZipCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 5))}
          />
        </label>
      </div>

      <label className={styles.checkboxRow}>
        <Checkbox
          data-testid="household-attestation-checkbox"
          checked={householdAttested}
          onChange={(e) => onChangeHouseholdAttested(e.target.checked)}
          style={{ marginTop: 2 }}
        />
        <span>
          <strong>Signed Household Attestation:</strong> I attest that{' '}
          <strong>{householdSize}</strong> {householdSize === 1 ? 'person lives' : 'people live'} in
          my household for 2026 FPL eligibility calculation.
        </span>
      </label>

      <label className={styles.checkboxRow}>
        <Checkbox
          checked={shareImmediately}
          onChange={(e) => onChangeShareImmediately(e.target.checked)}
          style={{ marginTop: 2 }}
        />
        <span>
          Share signed eligibility bands with <strong>{session.organizationName}</strong> for{' '}
          <strong>{session.programLabel}</strong> now
        </span>
      </label>

      <button
        type="button"
        className={styles.primaryBtn}
        data-testid="approval-mint-btn"
        disabled={!householdAttested}
        onClick={onComplete}
      >
        <Lock size={15} aria-hidden="true" />
        Verify &amp; Mint Signed Proof
      </button>
      <button type="button" className={styles.secondaryBtn} onClick={onBack}>
        Back to consent
      </button>
    </>
  );
}
