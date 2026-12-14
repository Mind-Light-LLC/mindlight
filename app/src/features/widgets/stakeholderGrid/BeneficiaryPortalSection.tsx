import React, { useMemo, useState } from 'react';
import {
  RECIPIENT_KINDS,
  RECIPIENT_KIND_LABELS,
  computeAreaBenefitAllotments,
  loadBeneficiaryPortalState,
  saveBeneficiaryPortalState,
  type BenefitAwardRecord,
  type BenefitAwardStatus,
  type BeneficiaryPortalProfile,
  type BeneficiaryPortalState,
  type RecipientKind,
} from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import { PhilVerifyOnceCard } from '@features/beneficiary-verify';
import styles from './BeneficiaryPortalSection.module.css';

export interface BeneficiaryPortalSectionProps {
  scopeId: string;
  isPreview: boolean;
  onNotify?: (message: string) => void;
}

const STATUS_LABELS: Readonly<Record<BenefitAwardStatus, string>> = {
  offered: 'Offered',
  accepted: 'Accepted',
  verified: 'Docs Verified',
  disbursed: 'Disbursed',
  declined: 'Declined',
};

const ALLOTMENT_STATUS_LABELS: Readonly<Record<string, string>> = {
  provided: 'Provided',
  eligible: 'Allotted',
  needs_info: 'Needs Info',
  not_connected: 'Available when offered',
};

export function BeneficiaryPortalSection({
  scopeId,
  isPreview,
  onNotify,
}: BeneficiaryPortalSectionProps): React.ReactElement {
  const [viewMode, setViewMode] = useState<'portal' | 'ledger'>('portal');
  const [portalState, setPortalState] = useState<BeneficiaryPortalState>(() =>
    loadBeneficiaryPortalState(scopeId, isPreview),
  );

  const allotments = useMemo(
    () => computeAreaBenefitAllotments(portalState.profile, portalState.awards),
    [portalState.awards, portalState.profile],
  );

  const updateProfile = (patch: Partial<BeneficiaryPortalProfile>): void => {
    setPortalState((prev) => {
      const next: BeneficiaryPortalState = { ...prev, profile: { ...prev.profile, ...patch } };
      saveBeneficiaryPortalState(scopeId, next);
      return next;
    });
  };

  const updateAwardStatus = (award: BenefitAwardRecord, nextStatus: BenefitAwardStatus): void => {
    setPortalState((prev) => {
      const next: BeneficiaryPortalState = {
        ...prev,
        awards: prev.awards.map((a) =>
          a.id === award.id
            ? { ...a, status: nextStatus, updatedAtIso: new Date().toISOString() }
            : a,
        ),
      };
      saveBeneficiaryPortalState(scopeId, next);
      return next;
    });
    onNotify?.(`${award.title}: marked ${STATUS_LABELS[nextStatus]}.`);
  };

  return (
    <section
      className={styles.portalWrap}
      data-testid="beneficiary-portal-section"
      aria-label="Beneficiary Benefits and Tax Guidelines Portal"
    >
      <div className={styles.portalHead}>
        <div className={styles.portalTitleGroup}>
          <h2 className={styles.portalTitle}>Benefits, Scholarships, and Area Tax Guidelines</h2>
          <p className={styles.portalSub}>
            View active benefits, local FPL/AMI and tax allotments, and accept offers in one portal.
          </p>
        </div>
        <div className={styles.modeTabs} role="tablist" aria-label="Beneficiary portal view">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'portal'}
            className={styles.modeTab}
            data-testid="beneficiary-portal-tab"
            onClick={() => setViewMode('portal')}
          >
            Recipient Portal
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'ledger'}
            className={styles.modeTab}
            data-testid="beneficiary-ledger-tab"
            onClick={() => setViewMode('ledger')}
          >
            Who Gets the Benefit ({portalState.awards.length})
          </button>
        </div>
      </div>

      {viewMode === 'portal' ? (
        <>
          <PhilVerifyOnceCard scopeId={scopeId} onNotify={onNotify} />
          <div className={styles.controlsRow}>
            <label className={styles.field}>
              <span>Recipient Type</span>
              <CustomSelect
                aria-label="Recipient Type"
                data-testid="portal-recipient-kind"
                value={portalState.profile.recipientKind}
                onChange={(e) => updateProfile({ recipientKind: e.target.value as RecipientKind })}
                options={RECIPIENT_KINDS.map((rk) => ({
                  value: rk,
                  label: RECIPIENT_KIND_LABELS[rk],
                }))}
              />
            </label>
            <label className={styles.field}>
              <span>ZIP Code</span>
              <input
                type="text"
                className={styles.input}
                aria-label="ZIP Code"
                data-testid="portal-zip-input"
                value={portalState.profile.zipCode}
                placeholder="e.g. 94612"
                onChange={(e) => updateProfile({ zipCode: e.target.value })}
              />
            </label>
            <label className={styles.field}>
              <span>Household Size</span>
              <input
                type="number"
                min={1}
                max={12}
                className={styles.input}
                aria-label="Household Size"
                data-testid="portal-size-input"
                value={portalState.profile.householdSize}
                onChange={(e) =>
                  updateProfile({ householdSize: Math.max(1, Number(e.target.value) || 1) })
                }
              />
            </label>
            <label className={styles.field}>
              <span>Annual Income (USD)</span>
              <input
                type="number"
                min={0}
                className={styles.input}
                aria-label="Annual Income"
                data-testid="portal-income-input"
                value={portalState.profile.annualIncomeUsd ?? ''}
                placeholder="e.g. 38500"
                onChange={(e) =>
                  updateProfile({
                    annualIncomeUsd:
                      e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                  })
                }
              />
            </label>
          </div>

          {portalState.awards.length > 0 ? (
            <div className={styles.awardsList} data-testid="portal-awards-list">
              {portalState.awards.map((award) => (
                <div
                  key={award.id}
                  className={styles.awardRow}
                  data-testid={`portal-award-${award.id}`}
                >
                  <div className={styles.awardInfo}>
                    <span className={styles.awardTitle}>
                      {award.title} (${award.amountUsd.toLocaleString()})
                    </span>
                    <span className={styles.awardSub}>
                      {RECIPIENT_KIND_LABELS[award.recipientKind]} · {award.guidelineBasis} ·
                      Status: {STATUS_LABELS[award.status]}
                    </span>
                  </div>
                  <div className={styles.awardActions}>
                    {award.status === 'offered' ? (
                      <>
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          data-testid={`accept-award-${award.id}`}
                          onClick={() => updateAwardStatus(award, 'accepted')}
                        >
                          Accept Benefit
                        </button>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          data-testid={`decline-award-${award.id}`}
                          onClick={() => updateAwardStatus(award, 'declined')}
                        >
                          Decline
                        </button>
                      </>
                    ) : (
                      <span className={styles.statusPill}>{STATUS_LABELS[award.status]}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          <div className={styles.allotmentGrid} data-testid="portal-allotment-grid">
            {allotments.map((item) => (
              <div
                key={item.category}
                className={styles.allotmentCard}
                data-testid={`allotment-card-${item.category}`}
              >
                <div className={styles.allotmentTop}>
                  <span className={styles.allotmentLabel}>{item.label}</span>
                  <span className={styles.statusPill}>{ALLOTMENT_STATUS_LABELS[item.status]}</span>
                </div>
                <div className={styles.allotmentValue}>{item.allottedLabel}</div>
                <p className={styles.allotmentMeta}>{item.basisLabel}</p>
                <p className={styles.allotmentMeta}>{item.taxTreatmentNote}</p>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className={styles.awardsList} data-testid="operator-benefit-ledger">
          {portalState.awards.length === 0 ? (
            <p className={styles.privacyNote}>
              No awards issued yet. Sponsoring nonprofits can stage scholarships, utility credits,
              or housing grants here.
            </p>
          ) : (
            portalState.awards.map((award) => (
              <div
                key={award.id}
                className={styles.awardRow}
                data-testid={`ledger-row-${award.id}`}
              >
                <div className={styles.awardInfo}>
                  <span className={styles.awardTitle}>
                    {award.recipientName} · {award.title} (${award.amountUsd.toLocaleString()})
                  </span>
                  <span className={styles.awardSub}>
                    {RECIPIENT_KIND_LABELS[award.recipientKind]} · {award.guidelineBasis} ·{' '}
                    {STATUS_LABELS[award.status]}
                  </span>
                </div>
                <div className={styles.awardActions}>
                  {award.status === 'accepted' ? (
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      data-testid={`verify-award-${award.id}`}
                      onClick={() => updateAwardStatus(award, 'verified')}
                    >
                      Verify Docs
                    </button>
                  ) : null}
                  {award.status === 'verified' ? (
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      data-testid={`disburse-award-${award.id}`}
                      onClick={() => updateAwardStatus(award, 'disbursed')}
                    >
                      Mark Disbursed
                    </button>
                  ) : null}
                  {award.status !== 'accepted' && award.status !== 'verified' ? (
                    <span className={styles.statusPill}>{STATUS_LABELS[award.status]}</span>
                  ) : null}
                </div>
              </div>
            ))
          )}
          <p className={styles.privacyNote}>
            Zero-PII boundary: Sponsoring operators see recipient status and proof verification;
            external donors and third-party funders see redacted aggregates only.
          </p>
        </div>
      )}
    </section>
  );
}
