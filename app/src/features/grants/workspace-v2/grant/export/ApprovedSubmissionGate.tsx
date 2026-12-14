import React, { useEffect, useMemo, useState } from 'react';
import { grantAuditEventsApi, grantMilestonesApi, submitGrantApplicationRpc } from '@api';
import Checkbox from '@components/ui/Checkbox';
import DatePicker from '@components/ui/DatePicker';
import type { WorkspaceDiagnostics } from '@lib/documentAst';
import {
  GRANT_WORKSPACE_TOKENS as T,
  URGENT,
  URGENT_BORDER,
  URGENT_SOFT,
} from '../../grantWorkspaceTokens';
import { reduceApprovalEvents } from '../review/approvalReducer';
import { shortPackageHash } from './computePackageHash';
import { buildApplicationCanonicalDocument, type ExportInput } from './exportPipeline';
import { buildGateReason, useSubmissionGateReadiness } from './useSubmissionGateReadiness';

export interface ApprovedSubmissionGateProps {
  applicationId: string;
  effectiveGrantId: string | null;
  nonprofitId: string | null;
  title: string;
  /** Pre-computed CanonicalDocument workspace diagnostics (shown inside the workspace gate, never printed as red banners on external exports). */
  workspaceDiagnostics?: WorkspaceDiagnostics | null;
  /** Optional export input used to derive `workspaceDiagnostics.blockedLabels` when `workspaceDiagnostics` is omitted. */
  exportInput?: ExportInput | null;
  onStatusChange?: (state: { ready: boolean; submitted: boolean }) => void;
}

function readApiErrorMessage(err: unknown, fallback: string): string {
  if (
    err &&
    typeof err === 'object' &&
    typeof (err as { message?: unknown }).message === 'string'
  ) {
    const msg = (err as { message: string }).message.trim();
    if (msg.length > 0) return msg;
  }
  return fallback;
}

const ApprovedSubmissionGate: React.FC<ApprovedSubmissionGateProps> = ({
  applicationId,
  effectiveGrantId,
  nonprofitId,
  title,
  workspaceDiagnostics = null,
  exportInput = null,
  onStatusChange,
}) => {
  const { versions, events, gateLoadError } = useSubmissionGateReadiness(applicationId);
  const [followUpDate, setFollowUpDate] = useState('');
  const [seedFollowUp, setSeedFollowUp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  const latestVersion = versions[0] ?? null;
  const approval = reduceApprovalEvents(events);
  const approvalSatisfied = events.length > 0 && approval.readiness === 'approved';
  const isReady =
    Boolean(nonprofitId) &&
    Boolean(effectiveGrantId) &&
    latestVersion !== null &&
    approvalSatisfied &&
    !gateLoadError;

  const resolvedDiagnostics = useMemo<WorkspaceDiagnostics | null>(() => {
    if (workspaceDiagnostics) return workspaceDiagnostics;
    if (exportInput) return buildApplicationCanonicalDocument(exportInput).workspaceDiagnostics;
    if (latestVersion?.answersSnapshot) {
      return buildApplicationCanonicalDocument({
        title,
        questionAnswers: latestVersion.answersSnapshot,
      }).workspaceDiagnostics;
    }
    return null;
  }, [exportInput, latestVersion?.answersSnapshot, title, workspaceDiagnostics]);

  const blockedLabels = resolvedDiagnostics?.blockedLabels ?? [];

  useEffect(() => {
    onStatusChange?.({ ready: isReady, submitted });
  }, [isReady, onStatusChange, submitted]);

  const gateReason = buildGateReason({
    nonprofitId,
    gateLoadError,
    events,
    readiness: approval.readiness,
    hasVersion: latestVersion !== null,
  });

  const handleMarkSubmitted = async () => {
    if (!isReady || !effectiveGrantId || !nonprofitId || !latestVersion) return;
    setSaving(true);
    setError(null);
    setReceipt(null);
    try {
      const trimmedDue = followUpDate.trim() || null;
      const submitRes = await submitGrantApplicationRpc({
        nonprofitId,
        applicationId,
        method: 'portal',
        packageHash: latestVersion.packageHash,
        followUpDueDate: trimmedDue,
      });
      if (!submitRes || submitRes.error || !submitRes.data) {
        setError(
          `Could not mark grant submitted: ${readApiErrorMessage(submitRes?.error, 'Submission failed.')}`,
        );
        return;
      }

      let milestoneSeeded = Boolean(submitRes.data.milestone);
      let milestoneFailure: string | null = null;
      if (seedFollowUp && !milestoneSeeded) {
        const msRes = await grantMilestonesApi.create({
          nonprofit_id: nonprofitId,
          application_id: applicationId,
          title: `${title}: funder decision follow-up`,
          description: `Locked package v${latestVersion.version} (${shortPackageHash(latestVersion.packageHash)})`,
          due_date: null,
        });
        if (msRes.error || !msRes.data?.id) {
          milestoneFailure = readApiErrorMessage(msRes.error, 'Follow-up milestone failed.');
        } else {
          milestoneSeeded = true;
        }
      }

      if (typeof grantAuditEventsApi?.recordEvent === 'function') {
        try {
          await grantAuditEventsApi.recordEvent({
            application_id: applicationId,
            nonprofit_id: nonprofitId,
            event_type: 'export',
            summary: `Grant marked submitted against package v${latestVersion.version}.`,
            detail: {
              grantId: effectiveGrantId,
              submissionId: submitRes.data.submission.id,
              packageVersion: latestVersion.version,
              shortHash: shortPackageHash(latestVersion.packageHash),
              followUpDueDate: trimmedDue,
            },
          });
        } catch (auditErr) {
          console.warn('Approved submission audit emit failed (status kept):', auditErr);
        }
      }

      setSubmitted(true);
      if (milestoneFailure) {
        setError(
          `Grant status updated to submitted, but follow-up milestone failed: ${milestoneFailure}`,
        );
      } else {
        setReceipt(
          `Recorded submitted status for ${title} (locked package v${latestVersion.version}, hash ${shortPackageHash(latestVersion.packageHash)})${milestoneSeeded ? ` and scheduled decision follow-up${trimmedDue ? ` for ${trimmedDue}` : ''}` : ''}. External portal upload remains manual.`,
        );
      }
    } catch (err) {
      setError(
        `Could not mark grant submitted: ${err instanceof Error ? err.message : 'Unexpected error.'}`,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="Approved submission status"
      data-testid="approved-submission-gate"
      style={{
        border: `1px solid ${T.borderSubtle}`,
        borderRadius: '0.75rem',
        padding: '0.85rem 1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
        <h4 style={{ color: T.ink, fontSize: '0.9rem', fontWeight: 600, margin: 0 }}>
          Finalize approved submission
        </h4>
        <p style={{ color: T.muted, fontSize: '0.78rem', margin: 0 }}>
          Marks the grant record as submitted in Mind Light once named reviewers approve and lock a
          package version. It does not transmit files to external funder portals.
        </p>
      </div>

      {blockedLabels.length > 0 && (
        <div
          role="note"
          aria-label="Workspace readiness diagnostics"
          data-testid="approved-submission-blocked-diagnostics"
          style={{
            background: URGENT_SOFT,
            border: `1px solid ${URGENT_BORDER}`,
            borderRadius: '0.5rem',
            padding: '0.55rem 0.75rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.25rem',
          }}
        >
          <span style={{ color: URGENT, fontSize: '0.76rem', fontWeight: 600 }}>
            Unresolved items in workspace diagnostics (review before external submission):
          </span>
          <ul
            style={{
              margin: 0,
              paddingLeft: '1.1rem',
              color: T.ink,
              fontSize: '0.76rem',
            }}
          >
            {blockedLabels.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
        </div>
      )}

      {latestVersion && approvalSatisfied ? (
        <p style={{ color: T.ink, fontSize: '0.78rem', margin: 0 }}>
          Ready: locked package version {latestVersion.version} (hash{' '}
          <code>{shortPackageHash(latestVersion.packageHash)}</code>).
        </p>
      ) : (
        gateReason && (
          <p role="note" style={{ color: T.muted, fontSize: '0.78rem', margin: 0 }}>
            {gateReason}
          </p>
        )
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.76rem',
            color: T.muted,
            cursor: 'pointer',
          }}
        >
          <Checkbox
            aria-label="Seed post-submission decision milestone"
            checked={seedFollowUp}
            onChange={(e) => setSeedFollowUp(e.target.checked)}
            disabled={!isReady || saving || submitted}
          />
          <span>Seed decision follow-up milestone</span>
        </label>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.76rem',
            color: T.muted,
          }}
        >
          <span>Expected decision date (optional)</span>
          <DatePicker
            aria-label="Expected decision date"
            value={followUpDate}
            onChange={setFollowUpDate}
            disabled={!isReady || saving || submitted}
          />
        </label>

        <button
          type="button"
          data-testid="mark-grant-submitted-btn"
          disabled={!isReady || saving || submitted}
          onClick={() => void handleMarkSubmitted()}
          style={{
            background: isReady && !submitted ? T.goldSoft : T.card,
            color: isReady && !submitted ? T.gold : T.muted,
            border: `1px solid ${isReady && !submitted ? T.gold : T.borderStrong}`,
            borderRadius: '0.5rem',
            padding: '0.45rem 0.9rem',
            fontSize: '0.8rem',
            fontWeight: 600,
            cursor: isReady && !saving && !submitted ? 'pointer' : 'not-allowed',
            marginLeft: 'auto',
          }}
        >
          {saving
            ? 'Marking submitted...'
            : submitted
              ? 'Submitted recorded'
              : 'Mark grant submitted'}
        </button>
      </div>

      {error && (
        <p role="alert" style={{ color: URGENT, fontSize: '0.78rem', fontWeight: 600, margin: 0 }}>
          {error}
        </p>
      )}

      {receipt && (
        <p
          role="status"
          data-testid="approved-submission-receipt"
          style={{ color: T.ink, fontSize: '0.78rem', margin: 0 }}
        >
          {receipt}
        </p>
      )}
    </section>
  );
};

export default ApprovedSubmissionGate;
