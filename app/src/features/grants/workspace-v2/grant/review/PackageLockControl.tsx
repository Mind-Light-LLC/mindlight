import React from 'react';
import { GRANT_WORKSPACE_TOKENS as T, ON_ACCENT } from '../../grantWorkspaceTokens';
import { REQUIRED_REVIEWER_ROLES, reviewerRoleLabel } from './approvalRoleModel';
import type { ApprovalState, ReadinessSignal } from './approvalReducer';

/**
 * The lock control for the Review and Approval stage.
 *
 * The button is ENABLED only when the Wave E1 reducer reports the overall state as
 * all required roles approved (`readiness === 'approved'`) AND an org is in scope
 * for the RLS insert. Otherwise it is DISABLED with an honest reason (which roles
 * are still pending, or that changes were requested, or that no org is in scope).
 * Budget and attachment signals are ADVISORY context surfaced near the control,
 * never a hard block this wave. Presentational plus a single click delegate; the
 * lock write is delegated to the parent through `onLock`.
 */

/** Advisory-only context shown near the control (reuses existing readiness data). */
export interface PackageLockAdvisory {
  /** A short budget-readiness line, or null when there is nothing to surface. */
  budget: string | null;
  /** A short attachment-readiness line, or null when there is nothing to surface. */
  attachments: string | null;
}

export interface PackageLockControlProps {
  approval: ApprovalState;
  hasOrg: boolean;
  saving: boolean;
  advisory: PackageLockAdvisory;
  onLock: () => void;
}

/** The pending required roles (those without an approved decision). */
function pendingRoleLabels(approval: ApprovalState): string[] {
  return REQUIRED_REVIEWER_ROLES.filter(
    (role) => approval.perRole[role]?.decision !== 'approved',
  ).map((role) => reviewerRoleLabel(role));
}

/** The honest reason the lock is disabled, or null when it is enabled. */
function disabledReason(
  readiness: ReadinessSignal,
  approval: ApprovalState,
  hasOrg: boolean,
): string | null {
  if (!hasOrg) return 'No organization is in scope to lock this package.';
  if (readiness === 'changes_requested') {
    return 'A reviewer has requested changes. Resolve them before locking.';
  }
  if (readiness === 'pending') {
    const pending = pendingRoleLabels(approval);
    return `Awaiting approval from: ${pending.join(', ')}.`;
  }
  return null;
}

const PackageLockControl: React.FC<PackageLockControlProps> = ({
  approval,
  hasOrg,
  saving,
  advisory,
  onLock,
}) => {
  const reason = disabledReason(approval.readiness, approval, hasOrg);
  const enabled = reason === null && !saving;

  return (
    <div
      data-testid="package-lock-control"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
    >
      <h4 style={{ color: T.ink, fontSize: '0.85rem', fontWeight: 600, margin: 0 }}>
        Lock package
      </h4>

      {(advisory.budget || advisory.attachments) && (
        <ul
          data-testid="package-lock-advisory"
          style={{
            margin: 0,
            paddingLeft: '1.1rem',
            color: T.muted,
            fontSize: '0.78rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.15rem',
          }}
        >
          {advisory.budget && <li>{advisory.budget}</li>}
          {advisory.attachments && <li>{advisory.attachments}</li>}
        </ul>
      )}

      {reason && (
        <p
          id="package-lock-reason"
          role="note"
          style={{ color: T.muted, fontSize: '0.78rem', margin: 0 }}
        >
          {reason}
        </p>
      )}

      <button
        type="button"
        onClick={onLock}
        disabled={!enabled}
        aria-disabled={!enabled}
        aria-describedby={reason ? 'package-lock-reason' : undefined}
        style={{
          alignSelf: 'flex-start',
          color: enabled ? ON_ACCENT : T.muted,
          background: enabled ? T.gold : 'rgba(26, 26, 23, 0.06)',
          border: 'none',
          borderRadius: '0.55rem',
          padding: '0.4rem 0.9rem',
          fontSize: '0.82rem',
          fontWeight: 600,
          cursor: enabled ? 'pointer' : 'not-allowed',
        }}
      >
        {saving ? 'Locking' : 'Lock package'}
      </button>
    </div>
  );
};

export default PackageLockControl;
