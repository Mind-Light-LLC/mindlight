import React, { useMemo, useState } from 'react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useAuth } from '@contexts/AuthContext';
import type { ApprovalEvent } from '@api';
import { PhilArtifactApprovalStrip } from '@/features/phil';
import { GRANT_WORKSPACE_TOKENS as T, grantsGlass } from '../../grantWorkspaceTokens';
import {
  countAnsweredSnapshotEntries,
  mergeCanonicalSectionSnapshot,
  useCanonicalSectionSnapshot,
} from '../../hooks/useCanonicalSectionSnapshot';
import { useGrantApprovals } from '../../hooks/useGrantApprovals';
import { useGrantApprovalSubmit } from '../../hooks/useGrantApprovalSubmit';
import { useGrantPackageVersions } from '../../hooks/useGrantPackageVersions';
import { REVIEWER_ROLES, reviewerRoleLabel } from './approvalRoleModel';
import { reduceApprovalEvents, type ApprovalState, type ReadinessSignal } from './approvalReducer';
import { canSignOff } from './reviewerPermission';
import { isGrantApprovalPhilEnabled } from './grantApprovalPhilFlag';
import { computePackageHash } from '../export';
import ApprovalRoleRow from './ApprovalRoleRow';
import SignOffControl, { type SignOffSubmission } from './SignOffControl';
import PackageLockControl, { type PackageLockAdvisory } from './PackageLockControl';
import PackageVersionHistory from './PackageVersionHistory';

/**
 * The Review and Approval stage panel: the four-role approval chain (each role's
 * current status pill and last note derived from the append-only event log), the
 * event history in order, a permission-gated sign-off control, and the locked,
 * versioned package. Reads and the sign-off write go through `useGrantApprovals`;
 * the lock read and write go through `useGrantPackageVersions` (`@api` only). The
 * lock is enabled only when the reducer reports `readiness === 'approved'`. Honest
 * empty state before any event or version.
 */

export interface ReviewApprovalPanelProps {
  applicationId: string;
  /** The answers snapshot captured into a locked version; null when unavailable. */
  questionAnswers?: unknown;
}

/** Build the per-role decision snapshot stored on a locked version. */
function buildApprovalSummary(approval: ApprovalState): Record<string, unknown> {
  const summary: Record<string, unknown> = {};
  for (const role of REVIEWER_ROLES) {
    const state = approval.perRole[role];
    summary[role] = {
      decision: state?.decision ?? null,
      last_event_at: state?.lastEventAt ?? null,
    };
  }
  return { readiness: approval.readiness, per_role: summary };
}

/** Advisory-only budget / attachment context near the lock control. */
function buildAdvisory(questionAnswers: Record<string, unknown> | null): PackageLockAdvisory {
  const answerCount = countAnsweredSnapshotEntries(questionAnswers);
  return {
    budget:
      answerCount > 0
        ? `${answerCount} answered field(s) will be captured in this version.`
        : 'No answers are captured yet. The version will record an empty snapshot.',
    attachments: 'Attachment readiness is advisory this stage and does not block the lock.',
  };
}

const READINESS_LABEL: Record<ReadinessSignal, string> = {
  approved: 'All required roles have approved',
  changes_requested: 'A reviewer has requested changes',
  pending: 'Awaiting sign-off from every required role',
};

function decisionLabel(event: ApprovalEvent): string {
  if (event.decision === 'approved') return 'approved';
  if (event.decision === 'rejected') return 'rejected';
  return 'requested changes';
}

const ReviewApprovalPanel: React.FC<ReviewApprovalPanelProps> = ({
  applicationId,
  questionAnswers = null,
}) => {
  const { nonprofitId, isAdminOrFounder } = useWorkspace();
  const { user } = useAuth();
  const { events, loading, error, recordEvent, saving } = useGrantApprovals(applicationId);
  const orgId = typeof nonprofitId === 'string' ? nonprofitId : '';
  const { versions, lock, saving: locking } = useGrantPackageVersions(applicationId, orgId);
  const { sectionDrafts } = useCanonicalSectionSnapshot(applicationId);

  const approval = reduceApprovalEvents(events);
  const { perRole, readiness } = approval;
  const allowed = canSignOff(Boolean(isAdminOrFounder));
  const hasEvents = events.length > 0;
  const answersRecord = useMemo(
    () => mergeCanonicalSectionSnapshot(questionAnswers, sectionDrafts),
    [questionAnswers, sectionDrafts],
  );
  const advisory = buildAdvisory(answersRecord);

  const actorId = user?.id ?? '';
  // Flag-branch routing. With VITE_GRANTS_APPROVAL_PHIL OFF (default), `submit` calls
  // the injected E1 `recordEvent` with the byte-identical row; ON, it routes through
  // the phil `grant_approval` transport and surfaces any error via `submitError`.
  const {
    submit,
    busy: submitting,
    error: submitError,
  } = useGrantApprovalSubmit({
    applicationId,
    nonprofitId: orgId,
    actorId,
    recordEvent,
  });

  // Flag ON only: a sign-off click stages the submission and a reviewer explicitly
  // confirms via the approve-strip before anything is committed. Flag OFF keeps the
  // byte-identical E1 path (direct `submit` -> `recordEvent`, no strip, no staging).
  const philApproval = isGrantApprovalPhilEnabled();
  const [pending, setPending] = useState<SignOffSubmission | null>(null);

  const onSubmit = (submission: SignOffSubmission): void => {
    if (!orgId || !actorId) return;
    if (philApproval) {
      setPending(submission);
      return;
    }
    void submit(submission);
  };

  const onApprovePending = (): void => {
    if (!pending) return;
    void submit(pending).then((ok) => {
      if (ok) setPending(null);
    });
  };

  const onDismissPending = (): void => {
    setPending(null);
  };

  const onLock = (): void => {
    if (readiness !== 'approved' || !orgId) return;
    void lock({
      package_hash: computePackageHash(answersRecord),
      answers_snapshot: answersRecord,
      approval_summary: buildApprovalSummary(approval),
    });
  };

  const approvedCount = REVIEWER_ROLES.filter(
    (role) => perRole[role]?.decision === 'approved',
  ).length;

  return (
    <section
      data-testid="review-panel"
      aria-label="Review and Approval"
      style={{
        ...grantsGlass('surface'),
        borderRadius: 18,
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        padding: 18,
        fontFamily: T.font,
      }}
    >
      <header style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <h3
              style={{
                color: T.muted,
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                margin: 0,
              }}
            >
              Review and Approval
            </h3>
            <span
              style={{
                color: T.muted,
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
            >
              · {approvedCount} of {REVIEWER_ROLES.length} collected
            </span>
          </div>
          <span style={{ fontSize: 12, color: T.muted }}>who must say yes before it goes</span>
        </div>
        <p role="status" style={{ color: T.muted, fontSize: '0.82rem', margin: 0 }}>
          {READINESS_LABEL[readiness]}
        </p>
      </header>

      {error && (
        <p role="alert" style={{ color: T.gold, fontSize: '0.82rem', margin: 0 }}>
          The approval chain could not load. {error}
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {REVIEWER_ROLES.map((role) => (
          <ApprovalRoleRow key={role} state={perRole[role]} />
        ))}
      </div>

      <div
        style={{
          padding: 12,
          borderRadius: 12,
          background: T.bgSurface,
          fontSize: 12.5,
          color: T.ink,
        }}
      >
        <strong>Phil consistency check</strong>
        <div style={{ color: T.muted, marginTop: 3 }}>
          Phil checks the budget and narrative figures against your Finances and Programs records so
          approvers see any mismatch before locking the package.
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        <h4 style={{ color: T.ink, fontSize: '0.85rem', fontWeight: 600, margin: 0 }}>History</h4>
        {!hasEvents && !loading && (
          <p style={{ color: T.muted, fontSize: '0.8rem', margin: 0 }}>
            No sign-off has been recorded yet. Each reviewer role starts pending; the first recorded
            decision appears here.
          </p>
        )}
        {hasEvents && (
          <ol
            data-testid="approval-history"
            style={{
              margin: 0,
              paddingLeft: '1.1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.3rem',
            }}
          >
            {events.map((event) => (
              <li
                key={event.id || `${event.reviewerRole}-${event.createdAt}`}
                style={{ color: T.ink, fontSize: '0.8rem' }}
              >
                <strong>{reviewerRoleLabel(event.reviewerRole)}</strong> {decisionLabel(event)}
                {event.note.length > 0 ? `: ${event.note}` : ''}
              </li>
            ))}
          </ol>
        )}
      </div>

      {submitError && (
        <p role="alert" style={{ color: T.gold, fontSize: '0.82rem', margin: 0 }}>
          The sign-off could not be recorded. {submitError}
        </p>
      )}

      <SignOffControl canSignOff={allowed} saving={saving || submitting} onSubmit={onSubmit} />

      {philApproval && pending && (
        <div
          data-testid="pending-phil-approval"
          style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}
        >
          <p role="status" style={{ color: T.muted, fontSize: '0.8rem', margin: 0 }}>
            Confirm this {reviewerRoleLabel(pending.reviewerRole)} sign-off to record it.
          </p>
          <PhilArtifactApprovalStrip
            approveLabel="Confirm sign-off"
            busy={submitting}
            error={submitError}
            onApprove={onApprovePending}
            onDismiss={onDismissPending}
          />
        </div>
      )}

      <PackageLockControl
        approval={approval}
        hasOrg={orgId.length > 0}
        saving={locking}
        advisory={advisory}
        onLock={onLock}
      />

      <PackageVersionHistory versions={versions} />
    </section>
  );
};

export default ReviewApprovalPanel;
