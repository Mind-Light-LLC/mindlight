import type { CSSProperties } from 'react';
import { brand, semantic, tint, typography, workspaceAccent } from '@styles/tokens';
import {
  CONFIDENTIAL_WALLET_SUPPRESSED_BADGE,
  PROOF_BLOCKED_BADGE,
  PROOF_VALID_BADGE,
  type CaseActionReviewModel,
  type DisbursementReviewModel,
  type MonitorProposalReviewModel,
  type VerificationReviewModel,
} from './reviewAppModel';

const INK = 'var(--ml-color-text-primary)';
const MUTED = 'var(--ml-color-text-muted)';
const CARD_BG = 'var(--ml-color-surface-card)';
const BORDER = 'var(--ml-color-border-subtle)';

const cardStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.55rem',
  padding: '0.75rem 0.85rem',
  borderRadius: '0.75rem',
  background: CARD_BG,
  border: `1px solid ${BORDER}`,
  fontFamily: typography.family,
  color: INK,
};

const headerRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: '0.45rem',
};

const headingLabelStyle: CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 800,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: MUTED,
};

const dlGridStyle: CSSProperties = {
  margin: 0,
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
  gap: '0.45rem 0.75rem',
};

const dtStyle: CSSProperties = {
  fontSize: '0.7rem',
  fontWeight: 700,
  color: MUTED,
};

const ddStyle: CSSProperties = {
  margin: '0.1rem 0 0',
  fontSize: '0.82rem',
  fontWeight: 700,
  color: INK,
};

function badgeStyle(hue: string): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    padding: '0.15rem 0.55rem',
    borderRadius: '999px',
    fontSize: '0.7rem',
    fontWeight: 800,
    color: hue,
    background: tint(hue, 0.12),
    border: `1px solid ${hue}`,
  };
}

function Field({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div>
      <dt style={dtStyle}>{label}</dt>
      <dd style={ddStyle}>{value}</dd>
    </div>
  );
}

export function VerificationReviewCard({
  review,
}: {
  review: VerificationReviewModel;
}): JSX.Element {
  const sourceLabel = review.verificationSource === 'payroll' ? 'Payroll' : 'Bank';
  const householdText =
    review.householdSize !== null
      ? `${review.householdSize} ${review.householdSize === 1 ? 'person' : 'people'}`
      : 'Not recorded';

  return (
    <div style={cardStyle} data-testid="review-card-verification">
      <div style={headerRowStyle}>
        <span style={headingLabelStyle}>Eligibility verification review</span>
        {review.confidentialCase ? (
          <span style={badgeStyle(semantic.warning)} data-testid="verification-confidential-badge">
            {CONFIDENTIAL_WALLET_SUPPRESSED_BADGE}
          </span>
        ) : null}
      </div>
      <dl style={dlGridStyle}>
        <Field label="Resident" value={review.residentLabel} />
        <Field label="Income band" value={review.incomeBand} />
        <Field label="Household size" value={householdText} />
        <Field label="Verification source" value={sourceLabel} />
        <Field label="Good through" value={review.goodThroughDate ?? 'Upon approval'} />
        <Field label="Receipt hash" value={review.receiptHashPrefix ?? 'Pending'} />
      </dl>
    </div>
  );
}

export function DisbursementReviewCard({
  review,
}: {
  review: DisbursementReviewModel;
}): JSX.Element {
  const proofTone = review.proofValid ? semantic.success : semantic.danger;
  const proofText = review.proofValid ? PROOF_VALID_BADGE : PROOF_BLOCKED_BADGE;

  return (
    <div style={cardStyle} data-testid="review-card-disbursement">
      <div style={headerRowStyle}>
        <span style={headingLabelStyle}>Proof-locked disbursement review</span>
        <span
          role={review.proofValid ? undefined : 'alert'}
          style={badgeStyle(proofTone)}
          data-testid="disbursement-proof-badge"
        >
          {proofText}
        </span>
      </div>
      <dl style={dlGridStyle}>
        <Field label="Payee / resident ref" value={review.payeeReference} />
        <Field label="Amount" value={review.amountLabel} />
        <Field label="Fund / program" value={review.fundSource} />
        <Field label="Approver gate" value={review.dualApproverStatus} />
      </dl>
    </div>
  );
}

export function CaseActionReviewCard({ review }: { review: CaseActionReviewModel }): JSX.Element {
  const tierHue =
    review.confidentialityTier === 'dv_protected'
      ? semantic.danger
      : review.confidentialityTier === 'confidential'
        ? semantic.warning
        : semantic.info;

  return (
    <div style={cardStyle} data-testid="review-card-case-action">
      <div style={headerRowStyle}>
        <span style={headingLabelStyle}>{review.actionTypeLabel}</span>
        <span style={badgeStyle(tierHue)} data-testid="case-confidentiality-badge">
          {review.confidentialityBadge}
        </span>
      </div>
      <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.45, fontWeight: 600 }}>
        {review.summary}
      </p>
    </div>
  );
}

export function MonitorProposalReviewCard({
  review,
}: {
  review: MonitorProposalReviewModel;
}): JSX.Element {
  const govHue =
    review.governanceLevel === 'Auto'
      ? semantic.warning
      : review.governanceLevel === 'Approve'
        ? workspaceAccent.grants
        : brand.gold;

  return (
    <div style={cardStyle} data-testid="review-card-monitor-proposal">
      <div style={headerRowStyle}>
        <span style={headingLabelStyle}>Standing monitor proposal</span>
        <span style={badgeStyle(govHue)} data-testid="monitor-governance-badge">
          Governance: {review.governanceLevel}
        </span>
      </div>
      <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.45, fontWeight: 600 }}>
        {review.predicateSummary}
      </p>
      <dl style={dlGridStyle}>
        <Field label="Source stream" value={review.sourceStream} />
        <Field label="Coalesce window" value={review.coalesceWindow} />
        <Field label="TTL expiry" value={review.ttlExpiryDate} />
      </dl>
    </div>
  );
}
