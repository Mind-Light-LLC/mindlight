import React from 'react';
import {
  GRANT_WORKSPACE_TOKENS as T,
  SECTION_STATUS_COLORS,
  SUCCESS_SOFT,
} from '../../grantWorkspaceTokens';
import { reviewerRoleLabel } from './approvalRoleModel';
import type { RoleState } from './approvalReducer';

/**
 * One row in the four-role approval chain (Board 39): circular role badge,
 * the reviewer-role label, a status pill for the role's current decision
 * (or a pending posture when the role has not signed off), and the last note
 * or approval channel hint. Presentational only, no data access.
 */

export interface ApprovalRoleRowProps {
  state: RoleState;
}

interface PillStyle {
  label: string;
  color: string;
  background: string;
}

const ROLE_INITIALS: Record<RoleState['role'], string> = {
  grants_lead: 'GL',
  program: 'PD',
  finance: 'TR',
  executive: 'ED',
};

function pillFor(state: RoleState): PillStyle {
  if (state.decision === 'approved') {
    return {
      label: 'Approved',
      color: SECTION_STATUS_COLORS.done,
      background: SUCCESS_SOFT,
    };
  }
  if (state.decision === 'changes_requested') {
    return {
      label: 'Changes requested',
      color: 'var(--ml-color-text-primary, #c78a2a)',
      background: 'rgba(199, 138, 42, 0.12)',
    };
  }
  if (state.decision === 'rejected') {
    return { label: 'Rejected', color: T.gold, background: T.goldSoft };
  }
  return { label: 'Pending', color: T.muted, background: T.bgSurface };
}

const ApprovalRoleRow: React.FC<ApprovalRoleRowProps> = ({ state }) => {
  const pill = pillFor(state);
  const approved = state.decision === 'approved';
  const initials = ROLE_INITIALS[state.role] ?? 'RV';

  return (
    <div
      data-testid={`approval-role-${state.role}`}
      style={{
        display: 'grid',
        gridTemplateColumns: '34px minmax(0, 1fr) auto',
        gap: 12,
        alignItems: 'center',
        padding: '12px 4px',
        borderBottom: `1px solid ${T.borderSubtle}`,
      }}
    >
      <div
        aria-hidden
        style={{
          width: 34,
          height: 34,
          borderRadius: 9999,
          background: approved ? SUCCESS_SOFT : T.goldSoft,
          color: approved ? SECTION_STATUS_COLORS.done : T.gold,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 12,
          fontWeight: 700,
        }}
      >
        {initials}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ color: T.ink, fontSize: 13.5, fontWeight: 700 }}>
          {reviewerRoleLabel(state.role)}
        </div>
        <p style={{ color: T.muted, fontSize: 12, margin: '2px 0 0' }}>
          {state.lastNote.length > 0
            ? state.lastNote
            : approved
              ? 'Approved in workspace'
              : 'One tap in the workspace or a reply by text.'}
        </p>
      </div>
      <span
        style={{
          color: pill.color,
          background: pill.background,
          borderRadius: 9999,
          padding: '3px 10px',
          fontSize: 11.5,
          fontWeight: 600,
          whiteSpace: 'nowrap',
        }}
      >
        {pill.label}
      </span>
    </div>
  );
};

export default ApprovalRoleRow;
