import React from 'react';
import { COMPANY_SIZE_OPTIONS } from './orgVerificationConfig';
import styles from './createAccountDoors.module.css';

export interface OrgVerificationCorporateFieldsProps {
  industry: string;
  onIndustryChange: (value: string) => void;
  annualPoolDollars: string;
  onAnnualPoolChange: (value: string) => void;
  companySize: string;
  onCompanySizeChange: (value: string) => void;
  busy: boolean;
}

const OrgVerificationCorporateFields = ({
  industry,
  onIndustryChange,
  annualPoolDollars,
  onAnnualPoolChange,
  companySize,
  onCompanySizeChange,
  busy,
}: OrgVerificationCorporateFieldsProps) => (
  <>
    <div className={styles.fieldGroup}>
      <label htmlFor="verify-company-industry" className={styles.fieldLabel}>
        Industry / Sector
      </label>
      <input
        id="verify-company-industry"
        type="text"
        className={styles.fieldInput}
        placeholder="Technology, Healthcare, Financial Services"
        value={industry}
        disabled={busy}
        onChange={(e) => onIndustryChange(e.target.value)}
      />
    </div>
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
        value={annualPoolDollars}
        disabled={busy}
        onChange={(e) => onAnnualPoolChange(e.target.value)}
      />
    </div>
    <fieldset className={`${styles.participationSet} ${styles.fieldFull}`}>
      <legend className={styles.fieldLabel}>Company size</legend>
      <div className={styles.relationshipPillGrid}>
        {COMPANY_SIZE_OPTIONS.map((size) => (
          <button
            key={size}
            type="button"
            aria-pressed={companySize === size}
            className={`${styles.relationshipPill} ${companySize === size ? styles.relationshipPillSelected : ''}`}
            onClick={() => onCompanySizeChange(size)}
          >
            {size}
          </button>
        ))}
      </div>
    </fieldset>
  </>
);

export default OrgVerificationCorporateFields;
