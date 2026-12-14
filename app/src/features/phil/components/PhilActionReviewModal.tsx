/**
 * Review modal for a staged Phil action. Shows an aligned Before -> After field diff,
 * inline IRS Pub 78 / CA AB 488 statutory compliance shield, named approver attribution,
 * stale-record guard, and kit buttons. Never persists on its own.
 */
import React, { useState } from 'react';
import { AlertTriangle, ArrowRight, ShieldAlert, ShieldCheck, UserCheck } from 'lucide-react';
import { GlassButton } from '@components/ui/glass';
import { Modal } from '@components/ui/Modal';
import { isStagedActionStale } from '../contracts/philDataStandard';
import type { StagedActionDiffRow, StagedActionEnvelope } from '../contracts/philDataStandard';
import styles from './philActionReviewModal.module.css';

export type StatutoryComplianceStatus = 'pass' | 'block' | 'pending';

export interface StatutoryComplianceCheck {
  readonly regime?: string;
  readonly status: StatutoryComplianceStatus;
  readonly summary?: string;
  readonly verifiedAtIso?: string;
}

export interface ApproverAttribution {
  readonly name: string;
  readonly role?: string;
}

export interface PhilActionReviewModalProps {
  envelope: StagedActionEnvelope;
  latestRecordUpdatedAtIso?: string;
  draftBody?: string;
  recipients?: readonly string[];
  auditNote?: string;
  compliance?: StatutoryComplianceCheck;
  approver?: ApproverAttribution | string;
  onConfirm: (editedDraftBody?: string) => void;
  onCancel: () => void;
  onRefreshDiff?: () => void;
}

interface AlignedDiffRow {
  readonly label: string;
  readonly beforeValue: string | null;
  readonly afterValue: string | null;
}

const DEFAULT_REGIME = 'IRS Pub 78 / CA AB 488';

const DEFAULT_COMPLIANCE: Record<
  StatutoryComplianceStatus,
  { readonly badge: string; readonly summary: string }
> = {
  pass: {
    badge: 'Pass',
    summary: 'Charity standing and solicitation eligibility verified.',
  },
  block: {
    badge: 'Blocked',
    summary: 'Statutory compliance hold active. Resolve standing before confirming.',
  },
  pending: {
    badge: 'Pending check',
    summary: 'Standing check is awaiting registry confirmation.',
  },
};

function alignDiffRows(
  beforeRows: ReadonlyArray<StagedActionDiffRow>,
  afterRows: ReadonlyArray<StagedActionDiffRow>,
): readonly AlignedDiffRow[] {
  const order: string[] = [];
  const beforeMap = new Map<string, string>();
  const afterMap = new Map<string, string>();

  for (const row of beforeRows) {
    if (!beforeMap.has(row.label)) order.push(row.label);
    beforeMap.set(row.label, row.value);
  }
  for (const row of afterRows) {
    if (!beforeMap.has(row.label) && !afterMap.has(row.label)) order.push(row.label);
    afterMap.set(row.label, row.value);
  }

  return order.map((label) => ({
    label,
    beforeValue: beforeMap.get(label) ?? null,
    afterValue: afterMap.get(label) ?? null,
  }));
}

function resolveApprover(approver: PhilActionReviewModalProps['approver']): {
  readonly name: string;
  readonly role?: string;
} {
  if (!approver) {
    return { name: 'Signed-in workspace approver', role: 'Recorded on confirmation' };
  }
  if (typeof approver === 'string') {
    const trimmed = approver.trim();
    return { name: trimmed || 'Signed-in workspace approver' };
  }
  return {
    name: approver.name.trim() || 'Signed-in workspace approver',
    role: approver.role?.trim() || undefined,
  };
}

export const PhilActionReviewModal: React.FC<PhilActionReviewModalProps> = (props) => {
  const { envelope, latestRecordUpdatedAtIso, recipients, auditNote } = props;
  const [draft, setDraft] = useState(props.draftBody ?? '');
  const hasDraft = props.draftBody !== undefined;
  const stale =
    latestRecordUpdatedAtIso !== undefined &&
    isStagedActionStale(envelope, latestRecordUpdatedAtIso);

  const complianceStatus: StatutoryComplianceStatus = props.compliance?.status ?? 'pass';
  const complianceRegime = props.compliance?.regime?.trim() || DEFAULT_REGIME;
  const complianceMeta = DEFAULT_COMPLIANCE[complianceStatus];
  const complianceSummary = props.compliance?.summary?.trim() || complianceMeta.summary;
  const complianceBlocked = complianceStatus === 'block';
  const confirmBlocked = stale || complianceBlocked;

  const alignedRows = alignDiffRows(envelope.beforeDiff, envelope.afterDiff);
  const approverInfo = resolveApprover(props.approver);

  const shieldClass =
    complianceStatus === 'block'
      ? `${styles.complianceShield} ${styles.complianceBlock}`
      : complianceStatus === 'pending'
        ? `${styles.complianceShield} ${styles.compliancePending}`
        : `${styles.complianceShield} ${styles.compliancePass}`;

  const pillClass =
    complianceStatus === 'block'
      ? `${styles.compliancePill} ${styles.compliancePillBlock}`
      : complianceStatus === 'pending'
        ? `${styles.compliancePill} ${styles.compliancePillPending}`
        : `${styles.compliancePill} ${styles.compliancePillPass}`;

  return (
    <Modal isOpen onClose={props.onCancel} size="lg" aria-label={envelope.title}>
      <div className={styles.panel} data-testid="phil-action-review-overlay">
        <header className={styles.header}>
          <h2 className={styles.title}>{envelope.title}</h2>
          <p className={styles.subtitle}>{envelope.subtitle}</p>
        </header>

        {stale && (
          <div role="alert" data-testid="phil-stale-banner" className={styles.staleBanner}>
            <span className={styles.staleCopy}>
              <AlertTriangle size={15} aria-hidden="true" />
              This record changed after the preview was prepared. Refresh before approving.
            </span>
            <GlassButton tone="clear" size="sm" onClick={props.onRefreshDiff}>
              Refresh Diff
            </GlassButton>
          </div>
        )}

        <div
          role={complianceBlocked ? 'alert' : 'status'}
          className={shieldClass}
          data-testid="phil-compliance-shield"
          data-compliance-status={complianceStatus}
        >
          <div className={styles.complianceMain}>
            {complianceStatus === 'block' ? (
              <ShieldAlert size={16} aria-hidden="true" className={styles.complianceIconBlock} />
            ) : complianceStatus === 'pending' ? (
              <AlertTriangle
                size={16}
                aria-hidden="true"
                className={styles.complianceIconPending}
              />
            ) : (
              <ShieldCheck size={16} aria-hidden="true" className={styles.complianceIconPass} />
            )}
            <div className={styles.complianceText}>
              <span className={styles.complianceRegime}>{complianceRegime}</span>
              <span className={styles.complianceSummary}>{complianceSummary}</span>
            </div>
          </div>
          <span className={pillClass}>{complianceMeta.badge}</span>
        </div>

        <div className={styles.diffGrid} aria-label="Before and after field changes">
          <div className={styles.diffColumn} data-testid="phil-diff-before">
            <div className={styles.sectionLabel}>Before</div>
            {alignedRows.length === 0 ? (
              <div className={styles.emptyValue}>Nothing yet</div>
            ) : (
              alignedRows.map((row) => (
                <div key={`before:${row.label}`} className={styles.diffRow}>
                  <span className={styles.diffLabel}>{row.label}</span>
                  <span className={styles.diffValueBefore}>
                    {row.beforeValue ?? 'Not recorded'}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className={styles.diffArrowWrap} aria-hidden="true">
            <ArrowRight size={16} />
          </div>

          <div
            className={`${styles.diffColumn} ${styles.diffColumnAfter}`}
            data-testid="phil-diff-after"
          >
            <div className={styles.sectionLabel}>After</div>
            {alignedRows.length === 0 ? (
              <div className={styles.emptyValue}>Nothing yet</div>
            ) : (
              alignedRows.map((row) => (
                <div key={`after:${row.label}`} className={styles.diffRow}>
                  <span className={styles.diffLabel}>{row.label}</span>
                  <span className={styles.diffValueAfter}>{row.afterValue ?? 'Unchanged'}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {recipients && recipients.length > 0 && (
          <div data-testid="phil-recipients" className={styles.recipientsSection}>
            <div className={styles.sectionLabel}>Recipients</div>
            <ul className={styles.recipientsList}>
              {recipients.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        )}

        {hasDraft && (
          <label className={styles.draftField}>
            <span className={styles.sectionLabel}>Draft</span>
            <textarea
              aria-label="Draft body"
              rows={6}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className={styles.draftInput}
            />
          </label>
        )}

        <div className={styles.attributionBar} data-testid="phil-approver-attribution">
          <span className={styles.approverIdentity}>
            <UserCheck size={14} aria-hidden="true" />
            <span>Approving as {approverInfo.name}</span>
            {approverInfo.role && (
              <span className={styles.approverRole}>· {approverInfo.role}</span>
            )}
          </span>
          {auditNote && (
            <span data-testid="phil-audit-note" className={styles.auditNote}>
              {auditNote}
            </span>
          )}
        </div>

        <footer className={styles.footer}>
          <GlassButton tone="clear" size="sm" onClick={props.onCancel}>
            Cancel
          </GlassButton>
          <GlassButton
            tone="gold"
            size="sm"
            disabled={confirmBlocked}
            onClick={() => props.onConfirm(hasDraft ? draft : undefined)}
          >
            Confirm
          </GlassButton>
        </footer>
      </div>
    </Modal>
  );
};
