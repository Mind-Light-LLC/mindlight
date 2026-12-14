import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const updateMember = vi.fn();
const toast = { success: vi.fn(), error: vi.fn() };

vi.mock('@api', () => ({
  teamApi: { updateMember: (...args: unknown[]) => updateMember(...args) },
}));
vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));
// The workspace select is a custom dropdown; a native one keeps this test about
// the section's own rules (who may change what, and what the server's refusal says).
vi.mock('@components/ui/CustomSelect', () => ({
  default: ({
    value,
    options,
    onChange,
    disabled,
  }: {
    value: string;
    options: { value: string; label: string }[];
    onChange: (e: { target: { value: string } }) => void;
    disabled?: boolean;
  }) => (
    <select
      aria-label="Approval role"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange({ target: { value: e.target.value } })}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));

import { EmployeeApprovalRoleSection } from './EmployeeApprovalRoleSection';

const staff = { id: 'm-1', role: 'staff', operator_role: null, profile_id: 'u-2' };

beforeEach(() => {
  updateMember.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

describe('EmployeeApprovalRoleSection', () => {
  it('shows the role the server derives when nothing is set, and that it cannot decide', () => {
    render(<EmployeeApprovalRoleSection member={staff} canManage isSelf={false} />);
    expect(screen.getByTestId('approval-role-current')).toHaveTextContent('Operator');
    expect(screen.getByText(/from their staff role/)).toBeInTheDocument();
    expect(screen.getByText(/waits for an approver/)).toBeInTheDocument();
  });

  it('shows a set override as set, with the decide line', () => {
    render(
      <EmployeeApprovalRoleSection
        member={{ ...staff, operator_role: 'approver' }}
        canManage={false}
        isSelf={false}
      />,
    );
    expect(screen.getByTestId('approval-role-current')).toHaveTextContent('Approver');
    expect(screen.getByText(/set for this person/)).toBeInTheDocument();
    expect(screen.getByText(/may decide work routed to them/)).toBeInTheDocument();
  });

  it('never offers the picker for your own row, even to an owner', () => {
    render(<EmployeeApprovalRoleSection member={staff} canManage isSelf />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByTestId('approval-role-reason')).toHaveTextContent(
      'You cannot change your own role.',
    );
  });

  it('tells a member who cannot manage the team why the picker is missing', () => {
    render(<EmployeeApprovalRoleSection member={staff} canManage={false} isSelf={false} />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByTestId('approval-role-reason')).toHaveTextContent(
      'Only an owner or admin can change this.',
    );
  });

  it('has no role to set for a roster entry that has not joined', () => {
    render(
      <EmployeeApprovalRoleSection
        member={{ ...staff, profile_id: null }}
        canManage
        isSelf={false}
      />,
    );
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByTestId('approval-role-reason')).toHaveTextContent(
      'Roles apply once this person joins the workspace.',
    );
  });

  it('writes operator_role through the team API and reports the new role', async () => {
    updateMember.mockResolvedValue({ data: { id: 'm-1', operator_role: 'approver' }, error: null });
    const onRefresh = vi.fn();
    render(
      <EmployeeApprovalRoleSection member={staff} canManage isSelf={false} onRefresh={onRefresh} />,
    );
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'approver' } });
    await waitFor(() =>
      expect(updateMember).toHaveBeenCalledWith('m-1', { operator_role: 'approver' }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Approval role set to Approver.'),
    );
    expect(screen.getByTestId('approval-role-current')).toHaveTextContent('Approver');
    expect(screen.getByText(/set for this person/)).toBeInTheDocument();
    expect(onRefresh).toHaveBeenCalled();
  });

  it("says in plain words when the policy refuses the write (PostgREST's no-row answer)", async () => {
    updateMember.mockResolvedValue({ data: null, error: { code: 'PGRST116', message: 'no rows' } });
    render(<EmployeeApprovalRoleSection member={staff} canManage isSelf={false} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'owner' } });
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Only someone more senior than this person can change their approval role.',
      ),
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByTestId('approval-role-current')).toHaveTextContent('Operator');
  });

  it('does not write when the chosen role is the current one', () => {
    render(<EmployeeApprovalRoleSection member={staff} canManage isSelf={false} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'operator' } });
    expect(updateMember).not.toHaveBeenCalled();
  });
});
