import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ApprovalRoleRow from './ApprovalRoleRow';
import type { RoleState } from './approvalReducer';

function state(overrides: Partial<RoleState> = {}): RoleState {
  return { role: 'finance', decision: null, lastNote: '', lastEventAt: null, ...overrides };
}

describe('ApprovalRoleRow', () => {
  it('renders a pending pill and no note when the role has not signed off', () => {
    render(<ApprovalRoleRow state={state()} />);
    const row = screen.getByTestId('approval-role-finance');
    expect(row).toHaveTextContent('Finance');
    expect(row).toHaveTextContent('Pending');
  });

  it('renders the approved pill and the last note', () => {
    render(
      <ApprovalRoleRow
        state={state({ decision: 'approved', lastNote: 'Budget checks out.', lastEventAt: 'x' })}
      />,
    );
    const row = screen.getByTestId('approval-role-finance');
    expect(row).toHaveTextContent('Approved');
    expect(row).toHaveTextContent('Budget checks out.');
  });

  it('renders the changes-requested pill', () => {
    render(<ApprovalRoleRow state={state({ decision: 'changes_requested', lastEventAt: 'x' })} />);
    expect(screen.getByTestId('approval-role-finance')).toHaveTextContent('Changes requested');
  });

  it('renders the rejected pill', () => {
    render(<ApprovalRoleRow state={state({ decision: 'rejected', lastEventAt: 'x' })} />);
    expect(screen.getByTestId('approval-role-finance')).toHaveTextContent('Rejected');
  });
});
