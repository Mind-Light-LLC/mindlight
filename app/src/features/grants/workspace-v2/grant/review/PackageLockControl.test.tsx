import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { ReviewerRole } from '@api';
import PackageLockControl, { type PackageLockAdvisory } from './PackageLockControl';
import type { ApprovalState, ReadinessSignal, RoleState } from './approvalReducer';

/**
 * PackageLockControl is ENABLED only when readiness is 'approved' and an org is in
 * scope; otherwise it is DISABLED with an honest reason (pending roles, changes
 * requested, or no org). The advisory budget / attachment context renders near the
 * control. The primary interaction (click to lock) is asserted.
 */

const ROLES: ReviewerRole[] = ['grants_lead', 'program', 'finance', 'executive'];

function roleState(role: ReviewerRole, decision: RoleState['decision']): RoleState {
  return { role, decision, lastNote: '', lastEventAt: decision ? 't' : null };
}

function approvalState(
  readiness: ReadinessSignal,
  decisions: Partial<Record<ReviewerRole, RoleState['decision']>>,
): ApprovalState {
  const perRole = {} as ApprovalState['perRole'];
  for (const role of ROLES) {
    perRole[role] = roleState(role, decisions[role] ?? null);
  }
  return { perRole, readiness };
}

const advisory: PackageLockAdvisory = {
  budget: '2 answered field(s) will be captured in this version.',
  attachments: 'Attachment readiness is advisory this stage and does not block the lock.',
};

const onLock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
});

describe('PackageLockControl', () => {
  it('renders ENABLED and calls onLock on click when readiness is approved', () => {
    const approved = approvalState('approved', {
      grants_lead: 'approved',
      program: 'approved',
      finance: 'approved',
      executive: 'approved',
    });
    render(
      <PackageLockControl
        approval={approved}
        hasOrg
        saving={false}
        advisory={advisory}
        onLock={onLock}
      />,
    );
    const button = screen.getByRole('button', { name: /Lock package/i });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it('renders DISABLED with the pending-roles reason when readiness is pending', () => {
    const pending = approvalState('pending', {
      grants_lead: 'approved',
      finance: 'approved',
    });
    render(
      <PackageLockControl
        approval={pending}
        hasOrg
        saving={false}
        advisory={advisory}
        onLock={onLock}
      />,
    );
    expect(screen.getByRole('button', { name: /Lock package/i })).toBeDisabled();
    const note = screen.getByText(/Awaiting approval from/i);
    expect(note).toHaveTextContent('Program');
    expect(note).toHaveTextContent('Executive');
  });

  it('renders DISABLED with the changes-requested reason', () => {
    const changes = approvalState('changes_requested', {
      finance: 'changes_requested',
    });
    render(
      <PackageLockControl
        approval={changes}
        hasOrg
        saving={false}
        advisory={advisory}
        onLock={onLock}
      />,
    );
    expect(screen.getByRole('button', { name: /Lock package/i })).toBeDisabled();
    expect(screen.getByText(/requested changes/i)).toBeInTheDocument();
  });

  it('renders DISABLED when no org is in scope', () => {
    const approved = approvalState('approved', {
      grants_lead: 'approved',
      program: 'approved',
      finance: 'approved',
      executive: 'approved',
    });
    render(
      <PackageLockControl
        approval={approved}
        hasOrg={false}
        saving={false}
        advisory={advisory}
        onLock={onLock}
      />,
    );
    expect(screen.getByRole('button', { name: /Lock package/i })).toBeDisabled();
    expect(screen.getByText(/No organization is in scope/i)).toBeInTheDocument();
  });

  it('renders the advisory budget and attachment context', () => {
    const approved = approvalState('approved', {
      grants_lead: 'approved',
      program: 'approved',
      finance: 'approved',
      executive: 'approved',
    });
    render(
      <PackageLockControl
        approval={approved}
        hasOrg
        saving={false}
        advisory={advisory}
        onLock={onLock}
      />,
    );
    const list = screen.getByTestId('package-lock-advisory');
    expect(list).toHaveTextContent('2 answered field(s)');
    expect(list).toHaveTextContent('Attachment readiness is advisory');
  });
});
