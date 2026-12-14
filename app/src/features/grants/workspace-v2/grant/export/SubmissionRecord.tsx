import React, { useMemo, useRef, useState } from 'react';
import { grantAuditEventsApi, submitGrantApplicationRpc, type SubmissionMethod } from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import { GRANT_WORKSPACE_TOKENS as T } from '../../grantWorkspaceTokens';
import { useGrantSubmissions } from '../../hooks/useGrantSubmissions';
import { computePackageHash, shortPackageHash } from './computePackageHash';

/**
 * Record-submission section plus submission history for the Submit and Export
 * stage. Submits through `submitGrantApplicationRpc` so server-side named human
 * approval in `grant_approval_events` is enforced atomically alongside recording
 * `grant_submissions` and marking `nonprofit_grant_applications.status = 'submitted'`.
 *
 * Honest framing: the history shows an explicit empty state before any submission
 * and never implies an external portal filing occurred. Data access is ONLY via
 * `@api` and `useGrantSubmissions`. No `any`, no em dashes.
 */

export interface SubmissionRecordProps {
  applicationId: string;
  /** Required for the org-scoped RPC call and the audit emit. */
  nonprofitId?: string | null;
  /** Answers snapshot hashed at record time. */
  questionAnswers?: unknown;
  /** Notifies parent panel when a submission is recorded. */
  onSubmitted?: () => void;
}

const METHOD_OPTIONS: ReadonlyArray<{ value: SubmissionMethod; label: string }> = [
  { value: 'grants_gov', label: 'Grants.gov' },
  { value: 'portal', label: 'Funder portal' },
  { value: 'email', label: 'Email' },
  { value: 'mail', label: 'Mail' },
  { value: 'other', label: 'Other' },
];

const METHOD_LABELS: Record<SubmissionMethod, string> = {
  grants_gov: 'Grants.gov',
  portal: 'Funder portal',
  email: 'Email',
  mail: 'Mail',
  other: 'Other',
};

const fieldStyle: React.CSSProperties = {
  background: T.card,
  color: T.ink,
  border: `1px solid ${T.borderStrong}`,
  borderRadius: '0.5rem',
  padding: '0.4rem 0.6rem',
  fontSize: '0.8rem',
  fontFamily: T.font,
};

const primaryButton: React.CSSProperties = {
  background: T.goldSoft,
  color: T.gold,
  border: `1px solid ${T.gold}`,
  borderRadius: '0.5rem',
  padding: '0.45rem 0.9rem',
  fontSize: '0.8rem',
  fontWeight: 600,
  cursor: 'pointer',
};

function formatTimestamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

const SubmissionRecord: React.FC<SubmissionRecordProps> = ({
  applicationId,
  nonprofitId = null,
  questionAnswers = null,
  onSubmitted,
}) => {
  const { submissions, loading, refetch, saving } = useGrantSubmissions(applicationId, nonprofitId);
  const [method, setMethod] = useState<SubmissionMethod>('grants_gov');
  const [confirmationNumber, setConfirmationNumber] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const packageHash = useMemo(() => computePackageHash(questionAnswers), [questionAnswers]);
  const canRecord = Boolean(nonprofitId);
  const isBusy = saving || isSubmitting;

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canRecord || !nonprofitId || isBusy || submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setError(null);
    const trimmedConfirmation = confirmationNumber.trim() || null;
    try {
      const rpcRes = await submitGrantApplicationRpc({
        nonprofitId,
        applicationId,
        method,
        packageHash,
        confirmationNumber: trimmedConfirmation,
      });
      if (!rpcRes || rpcRes.error || !rpcRes.data) {
        setError(rpcRes?.error?.message ?? 'Could not record the submission.');
        return;
      }

      refetch();
      onSubmitted?.();

      try {
        await grantAuditEventsApi.recordEvent({
          application_id: applicationId,
          nonprofit_id: nonprofitId,
          event_type: 'export',
          summary: `Submission recorded via ${METHOD_LABELS[method]}`,
          detail: {
            submissionId: rpcRes.data.submission.id,
            method,
            confirmationNumber: trimmedConfirmation,
            shortHash: shortPackageHash(packageHash),
          },
        });
      } catch (emitErr) {
        console.warn('Submission audit emit failed (record kept):', emitErr);
      }
      setConfirmationNumber('');
    } catch (recordErr) {
      setError(recordErr instanceof Error ? recordErr.message : 'Could not record the submission.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Record submission"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
        <h4 style={{ color: T.ink, fontSize: '0.9rem', fontWeight: 600, margin: 0 }}>
          Record submission
        </h4>
        <p style={{ color: T.muted, fontSize: '0.78rem', margin: 0 }}>
          Recording verifies named human approval on the server and logs that a package went out; it
          does not file anything on external portals.
        </p>
      </div>

      {canRecord ? (
        <form
          onSubmit={onSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}
        >
          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <span style={{ color: T.muted, fontSize: '0.75rem' }}>Method</span>
            <CustomSelect
              aria-label="Submission method"
              value={method}
              onChange={(e) => setMethod(e.target.value as SubmissionMethod)}
              options={METHOD_OPTIONS.map((opt) => ({ value: opt.value, label: opt.label }))}
              style={fieldStyle}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <span style={{ color: T.muted, fontSize: '0.75rem' }}>
              Confirmation number (optional)
            </span>
            <input
              aria-label="Confirmation number"
              type="text"
              value={confirmationNumber}
              onChange={(e) => setConfirmationNumber(e.target.value)}
              placeholder="If the funder returned one"
              style={fieldStyle}
            />
          </label>

          <p style={{ color: T.muted, fontSize: '0.72rem', margin: 0 }}>
            Package hash <code>{shortPackageHash(packageHash)}</code> and the current time are
            captured automatically when you confirm.
          </p>

          {error && (
            <p role="alert" style={{ color: T.gold, fontSize: '0.75rem', margin: 0 }}>
              {error}
            </p>
          )}

          <button type="submit" style={primaryButton} disabled={isBusy}>
            {isBusy ? 'Recording...' : 'Confirm submission'}
          </button>
        </form>
      ) : (
        <p style={{ color: T.muted, fontSize: '0.78rem', margin: 0 }}>
          Cannot record without an organization context.
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
        <h5 style={{ color: T.ink, fontSize: '0.8rem', fontWeight: 600, margin: 0 }}>
          Submission history
        </h5>
        {loading ? (
          <p style={{ color: T.muted, fontSize: '0.76rem', margin: 0 }}>Loading submissions...</p>
        ) : submissions.length === 0 ? (
          <p style={{ color: T.muted, fontSize: '0.76rem', margin: 0 }}>
            No submission recorded yet.
          </p>
        ) : (
          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.4rem',
            }}
          >
            {submissions.map((s) => (
              <li
                key={s.id}
                style={{
                  border: `1px solid ${T.borderSubtle}`,
                  borderRadius: '0.5rem',
                  padding: '0.5rem 0.65rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.15rem',
                }}
              >
                <span style={{ color: T.ink, fontSize: '0.78rem', fontWeight: 600 }}>
                  {METHOD_LABELS[s.method]}
                </span>
                <span style={{ color: T.muted, fontSize: '0.72rem' }}>
                  {formatTimestamp(s.submittedAt)}
                </span>
                {s.confirmationNumber && (
                  <span style={{ color: T.muted, fontSize: '0.72rem' }}>
                    Confirmation {s.confirmationNumber}
                  </span>
                )}
                <span style={{ color: T.muted, fontSize: '0.72rem' }}>
                  Hash <code>{shortPackageHash(s.packageHash)}</code>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

export default SubmissionRecord;
