import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { financeApprovalApi, type FinanceApprovalPolicy } from '@api/domains/approvals';
import FinanceApprovalPolicyPanel from './FinanceApprovalPolicyPanel';

const state = vi.hoisted(() => ({
  actorId: 'actor-a' as string | null,
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
}));
vi.mock('@api/domains/approvals', () => ({
  financeApprovalApi: { getPolicy: vi.fn(), setPolicy: vi.fn() },
}));
vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: state.actorId ? { id: state.actorId } : null }),
}));
vi.mock('@components/ui/Toast', () => ({ useToast: () => state }));
const getPolicy = vi.mocked(financeApprovalApi.getPolicy);
const setPolicy = vi.mocked(financeApprovalApi.setPolicy);
const policy = (patch: Partial<FinanceApprovalPolicy & { can_manage_policy: unknown }> = {}) => ({
  nonprofit_id: 'org-a',
  entity_type: 'invoice' as const,
  policy_revision: 1,
  policy_hash: 'a'.repeat(64),
  currency: 'USD',
  threshold_minor_units: 10000,
  required_approvals: 2,
  distinct_approvers: true as const,
  can_manage_policy: true,
  ...patch,
});
type Response = Awaited<ReturnType<typeof financeApprovalApi.getPolicy>>;
function deferred() {
  let resolve!: (value: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
beforeEach(() => {
  vi.clearAllMocks();
  state.actorId = 'actor-a';
  getPolicy.mockReset().mockResolvedValue({ data: policy(), error: null });
  setPolicy.mockReset();
});

describe('approval rule request boundaries', () => {
  it('ignores a late response after the organization changes', async () => {
    const old = deferred();
    getPolicy.mockReturnValueOnce(old.promise).mockResolvedValue({
      data: policy({ nonprofit_id: 'org-b', threshold_minor_units: 25000 }),
      error: null,
    });
    const view = render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    view.rerender(<FinanceApprovalPolicyPanel nonprofitId="org-b" />);
    expect(await screen.findByLabelText('Threshold')).toHaveValue('250.00');
    await act(async () => old.resolve({ data: policy(), error: null }));
    expect(screen.getByLabelText('Threshold')).toHaveValue('250.00');
  });

  it('ignores a late response after the actor changes', async () => {
    const old = deferred();
    getPolicy
      .mockReturnValueOnce(old.promise)
      .mockResolvedValue({ data: policy({ can_manage_policy: false }), error: null });
    const view = render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    state.actorId = 'actor-b';
    view.rerender(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    await screen.findByLabelText('Threshold');
    await act(async () => old.resolve({ data: policy(), error: null }));
    expect(screen.getByRole('button', { name: 'Save rule' })).toBeDisabled();
  });

  it('loads the selected entity independently and ignores the previous response', async () => {
    const old = deferred();
    getPolicy.mockReturnValueOnce(old.promise).mockResolvedValue({
      data: policy({ entity_type: 'expense_request', threshold_minor_units: 50000 }),
      error: null,
    });
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Record type' }));
    fireEvent.click(screen.getByRole('option', { name: 'Expense requests' }));
    expect(await screen.findByLabelText('Threshold')).toHaveValue('500.00');
    await act(async () => old.resolve({ data: policy(), error: null }));
    expect(screen.getByLabelText('Threshold')).toHaveValue('500.00');
    expect(getPolicy).toHaveBeenLastCalledWith('org-a', 'expense_request');
  });

  it('suppresses duplicate submits while the first write is pending', async () => {
    const pending = deferred();
    setPolicy.mockReturnValue(pending.promise);
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    await screen.findByLabelText('Threshold');
    const save = screen.getByRole('button', { name: 'Save rule' });
    fireEvent.click(save);
    fireEvent.click(save);
    expect(setPolicy).toHaveBeenCalledTimes(1);
    await act(async () => pending.resolve({ data: null, error: new Error('Lost response') }));
    expect(screen.getByRole('alert')).toHaveTextContent(/not confirmed/i);
    expect(state.success).not.toHaveBeenCalled();
  });

  it('does not invent success for a null write response', async () => {
    setPolicy.mockResolvedValue({ data: null, error: null });
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    await screen.findByLabelText('Threshold');
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/not confirmed/i);
    expect(screen.getByRole('button', { name: 'Save rule' })).toBeDisabled();
    expect(state.success).not.toHaveBeenCalled();
  });

  it('retains a confirmed save when the subsequent canonical reload fails', async () => {
    getPolicy
      .mockResolvedValueOnce({ data: policy(), error: null })
      .mockRejectedValue(new Error('Offline'));
    setPolicy.mockResolvedValue({
      data: policy({ policy_revision: 2, policy_hash: 'b'.repeat(64) }),
      error: null,
    });
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    await screen.findByLabelText('Threshold');
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    await screen.findByText(/Saved policy revision 2/);
    expect(await screen.findByRole('alert')).toHaveTextContent(/saved|reload/i);
    expect(screen.getByRole('button', { name: 'Save rule' })).toBeDisabled();
    expect(state.success).toHaveBeenCalledTimes(1);
    expect(state.error).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Reload rule' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load/i);
    expect(screen.getByText(/Saved policy revision 2/)).toBeInTheDocument();
    expect(setPolicy).toHaveBeenCalledTimes(1);
  });

  it('cannot restore stale data after an explicit newer reload', async () => {
    const old = deferred();
    getPolicy.mockReturnValueOnce(old.promise);
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    fireEvent.click(screen.getByRole('button', { name: 'Reload rule' }));
    await screen.findByLabelText('Threshold');
    await act(async () =>
      old.resolve({ data: policy({ threshold_minor_units: 99000 }), error: null }),
    );
    expect(screen.getByLabelText('Threshold')).toHaveValue('100.00');
  });

  it('does not request policy data without an authenticated actor', async () => {
    state.actorId = null;
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    await waitFor(() => expect(screen.getByText(/Sign in/)).toBeInTheDocument());
    expect(getPolicy).not.toHaveBeenCalled();
  });

  it('does not publish an old organization save receipt into the new scope', async () => {
    getPolicy.mockImplementation(async (nonprofitId, entityType) => ({
      data: policy({ nonprofit_id: nonprofitId, entity_type: entityType }),
      error: null,
    }));
    const pending = deferred();
    setPolicy.mockReturnValue(pending.promise);
    const view = render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    await screen.findByLabelText('Threshold');
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    view.rerender(<FinanceApprovalPolicyPanel nonprofitId="org-b" />);
    await screen.findByLabelText('Threshold');
    await act(async () =>
      pending.resolve({
        data: policy({ policy_revision: 2, policy_hash: 'b'.repeat(64) }),
        error: null,
      }),
    );
    expect(screen.queryByText(/Saved policy revision/)).not.toBeInTheDocument();
    expect(state.success).not.toHaveBeenCalled();
    expect(getPolicy).toHaveBeenLastCalledWith('org-b', 'invoice');
    expect(setPolicy).toHaveBeenCalledWith(expect.objectContaining({ nonprofitId: 'org-a' }));
  });
});
