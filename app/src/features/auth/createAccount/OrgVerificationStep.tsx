import React from 'react';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import NonprofitOrgSearchPanel from './NonprofitOrgSearchPanel';
import OrgVerificationCorporateFields from './OrgVerificationCorporateFields';
import type { OrgRoleDoorKind } from './orgVerificationConfig';
import { useOrgVerificationForm, type OrgVerificationPayload } from './useOrgVerificationForm';
import styles from './createAccountDoors.module.css';

export type { OrgVerificationPayload };

export interface OrgVerificationStepProps {
  door: OrgRoleDoorKind;
  userId: string;
  initialPick?: FederatedNonprofit | null;
  initialInviteToken?: string | null;
  onOpenWorkspace: (payload: OrgVerificationPayload) => void;
  onBack?: () => void;
}

const OrgVerificationStep = ({
  door,
  userId,
  initialPick = null,
  initialInviteToken = null,
  onOpenWorkspace,
  onBack,
}: OrgVerificationStepProps) => {
  const f = useOrgVerificationForm({
    door,
    userId,
    initialPick,
    initialInviteToken,
    onOpenWorkspace,
  });

  if (f.searchingView) {
    return (
      <NonprofitOrgSearchPanel
        mode={f.mode}
        onModeChange={f.setMode}
        query={f.query}
        onQueryChange={f.setQuery}
        searching={f.searching}
        results={f.results}
        searchDone={f.searchDone}
        errorMessage={f.errorMessage}
        onSearch={f.handleSearch}
        onSelectOrg={f.handleSelectOrg}
        onEnterManual={() => f.setSearchingView(false)}
        onBack={() => f.setSearchingView(false)}
      />
    );
  }

  const locationLine = [f.address, f.city, f.stateCode, f.zip].filter(Boolean).join(', ');

  return (
    <section
      className={styles.stepPanel}
      aria-label={`Verify ${door} organization details`}
      data-testid="nonprofit-verification-step"
    >
      <div className={styles.stepHeader}>
        <div>
          <h2 className={styles.stepHeadline}>{f.config.heading}</h2>
          <p className={styles.stepSummary}>{f.config.summary}</p>
        </div>
        {f.config.showOrgSearch ? (
          <button
            type="button"
            className={styles.secondaryBtn}
            data-testid="org-search-toggle-btn"
            onClick={() => f.setSearchingView(true)}
          >
            <Search size={14} aria-hidden="true" />
            Search registry
          </button>
        ) : null}
      </div>

      {f.errorMessage ? (
        <p className={styles.errorBanner} role="alert" data-testid="stakeholder-onboarding-error">
          {f.errorMessage}
        </p>
      ) : null}

      <form onSubmit={(e) => void f.handleSubmit(e)} className={styles.formGrid} noValidate>
        <div className={styles.fieldGroup}>
          <label htmlFor="verify-org-name" className={styles.fieldLabel}>
            {f.config.nameLabel}
          </label>
          <input
            id="verify-org-name"
            type="text"
            className={styles.fieldInput}
            placeholder={f.config.namePlaceholder}
            value={f.orgName}
            disabled={f.busy}
            onChange={(e) => f.setOrgName(e.target.value)}
          />
        </div>

        {f.config.showEin ? (
          <div className={styles.fieldGroup}>
            <label htmlFor="verify-org-ein" className={styles.fieldLabel}>
              EIN (Tax ID)
            </label>
            <input
              id="verify-org-ein"
              type="text"
              className={styles.fieldInput}
              placeholder="94-1234567"
              value={f.ein}
              disabled={f.busy}
              onChange={(e) => f.setEin(e.target.value)}
            />
          </div>
        ) : (
          <div className={styles.fieldGroup}>
            <label htmlFor="verify-org-website" className={styles.fieldLabel}>
              Company website
            </label>
            <input
              id="verify-org-website"
              type="url"
              className={styles.fieldInput}
              placeholder="https://pacificlabs.com"
              value={f.website}
              disabled={f.busy}
              onChange={(e) => f.setWebsite(e.target.value)}
            />
          </div>
        )}

        {f.config.showCorporateDetails ? (
          <OrgVerificationCorporateFields
            industry={f.industry}
            onIndustryChange={f.setIndustry}
            annualPoolDollars={f.annualPoolDollars}
            onAnnualPoolChange={f.setAnnualPoolDollars}
            companySize={f.companySize}
            onCompanySizeChange={f.setCompanySize}
            busy={f.busy}
          />
        ) : null}

        <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
          <label htmlFor="verify-org-address" className={styles.fieldLabel}>
            {f.config.showCorporateDetails ? 'Headquarters address' : 'Street address'}
          </label>
          <input
            id="verify-org-address"
            type="text"
            className={styles.fieldInput}
            placeholder="39155 Liberty St, Suite D460"
            value={f.address}
            disabled={f.busy}
            onChange={(e) => f.setAddress(e.target.value)}
          />
        </div>

        <div className={styles.fieldGroup}>
          <label htmlFor="verify-org-city" className={styles.fieldLabel}>
            City
          </label>
          <input
            id="verify-org-city"
            type="text"
            className={styles.fieldInput}
            placeholder="Fremont"
            value={f.city}
            disabled={f.busy}
            onChange={(e) => f.setCity(e.target.value)}
          />
        </div>

        <div className={styles.fieldRowCompact}>
          <div className={styles.fieldGroup}>
            <label htmlFor="verify-org-state" className={styles.fieldLabel}>
              State
            </label>
            <input
              id="verify-org-state"
              type="text"
              className={styles.fieldInput}
              placeholder="CA"
              maxLength={2}
              value={f.stateCode}
              disabled={f.busy}
              onChange={(e) => f.setStateCode(e.target.value.toUpperCase())}
            />
          </div>
          <div className={styles.fieldGroup}>
            <label htmlFor="verify-org-zip" className={styles.fieldLabel}>
              ZIP
            </label>
            <input
              id="verify-org-zip"
              type="text"
              className={styles.fieldInput}
              placeholder="94538"
              value={f.zip}
              disabled={f.busy}
              onChange={(e) => f.setZip(e.target.value)}
            />
          </div>
        </div>

        <fieldset
          className={`${styles.participationSet} ${styles.fieldFull}`}
          data-testid="verify-org-relationship-group"
        >
          <legend className={styles.fieldLabel}>Your position at this organization</legend>
          <div className={styles.relationshipPillGrid}>
            {f.config.positions.map((opt) => (
              <button
                key={opt}
                type="button"
                aria-pressed={f.position === opt}
                className={`${styles.relationshipPill} ${f.position === opt ? styles.relationshipPillSelected : ''}`}
                onClick={() => f.setPosition(opt)}
              >
                {opt}
              </button>
            ))}
          </div>
        </fieldset>

        {f.config.showInviteToken ? (
          <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
            <label htmlFor="stakeholder-invite-token" className={styles.fieldLabel}>
              Partner invite token (optional)
            </label>
            <input
              id="stakeholder-invite-token"
              type="text"
              className={styles.fieldInput}
              placeholder="Paste a nonprofit invite token if you received one"
              value={f.inviteToken}
              disabled={f.busy}
              onChange={(e) => f.setInviteToken(e.target.value)}
            />
          </div>
        ) : null}

        <div className={`${styles.assentRow} ${styles.fieldFull}`}>
          <Checkbox
            id="verify-org-confirm"
            checked={f.confirmed}
            disabled={f.busy}
            data-testid="verify-org-confirm-checkbox"
            onChange={(e) => f.setConfirmed(e.target.checked)}
          />
          <label htmlFor="verify-org-confirm" className={styles.assentLabel}>
            I confirm I am affiliated with{' '}
            <strong>{f.orgName.trim() || 'this organization'}</strong> as{' '}
            <strong>{f.position}</strong>
            {locationLine ? ` (${locationLine})` : ''}.
          </label>
        </div>

        <div className={`${styles.actionRow} ${styles.fieldFull}`}>
          {onBack ? (
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={f.busy}
              onClick={onBack}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Back
            </button>
          ) : null}
          <button
            type="submit"
            className={styles.goldBtn}
            disabled={f.busy}
            data-testid="stakeholder-provision-submit-btn"
          >
            {f.busy ? 'Opening workspace...' : 'Open workspace'}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </form>
    </section>
  );
};

export default OrgVerificationStep;
