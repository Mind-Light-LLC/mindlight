import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { financeApprovalApi, type FinanceApprovalPolicy } from '@api/domains/approvals';
import FinanceApprovalPolicyPanel from './FinanceApprovalPolicyPanel';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock('@api/domains/approvals', () => ({
  financeApprovalApi: { getPolicy: vi.fn(), setPolicy: vi.fn() },
}));
vi.mock('@contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'actor-a' } }) }));
vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));
const getPolicy = vi.mocked(financeApprovalApi.getPolicy);
const setPolicy = vi.mocked(financeApprovalApi.setPolicy);
const canonical = (
  patch: Partial<FinanceApprovalPolicy & { can_manage_policy: unknown }> = {},
) => ({
  nonprofit_id: 'org-a',
  entity_type: 'invoice' as const,
  policy_revision: 7,
  policy_hash: 'a'.repeat(64),
  currency: 'JPY',
  threshold_minor_units: 10000,
  required_approvals: 2,
  distinct_approvers: true as const,
  can_manage_policy: true,
  ...patch,
});
const change = (label: string, value: string) => {
  const control = screen.getByLabelText(label);
  if (control.getAttribute('role') === 'combobox') {
    fireEvent.click(control);
    const exact = screen.queryByRole('option', { name: value });
    fireEvent.click(exact ?? screen.getByRole('option', { name: new RegExp(`^${value}\\b`) }));
  } else fireEvent.change(control, { target: { value } });
};

beforeEach(() => {
  vi.clearAllMocks();
  getPolicy.mockReset().mockResolvedValue({ data: canonical(), error: null });
  setPolicy.mockReset();
});

describe('saved finance approval rule', () => {
  it('shows loading without inventing editable defaults', () => {
    getPolicy.mockReturnValue(new Promise(() => {}));
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    expect(screen.getByText(/Loading approval rule/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Threshold')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save rule' })).not.toBeInTheDocument();
  });

  it('loads canonical values and displays exact fixed hundredths with their code', async () => {
    getPolicy.mockResolvedValue({ data: canonical({ threshold_minor_units: 9001 }), error: null });
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    expect(await screen.findByLabelText('Threshold')).toHaveValue('90.01');
    expect(screen.getByLabelText('Currency')).toHaveTextContent(/JPY/);
    expect(screen.getByLabelText('Distinct approvers')).toHaveTextContent('2');
    expect(screen.getByText(/JPY 90\.01/)).toBeInTheDocument();
    expect(screen.getByText(/Policy revision 7/)).toBeInTheDocument();
  });

  it('labels the server default as unconfigured and requires explicit currency', async () => {
    getPolicy.mockResolvedValue({
      data: canonical({
        policy_revision: 0,
        currency: null,
        threshold_minor_units: 0,
        required_approvals: 1,
      }),
      error: null,
    });
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    expect(await screen.findByText(/No custom rule/)).toBeInTheDocument();
    expect(screen.getByLabelText('Currency')).toHaveTextContent(/choose a currency/i);
    expect(screen.getByLabelText('Distinct approvers')).toHaveTextContent('1');
    expect(screen.getByText(/One human approval/)).toBeInTheDocument();
  });

  it.each([false, undefined, 'true'])(
    'requires literal management capability, received %s',
    async (capability) => {
      getPolicy.mockResolvedValue({
        data: canonical({ can_manage_policy: capability }),
        error: null,
      });
      render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
      await screen.findByLabelText('Threshold');
      expect(screen.getByRole('button', { name: 'Save rule' })).toBeDisabled();
      expect(screen.getByLabelText('Threshold')).toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
      expect(setPolicy).not.toHaveBeenCalled();
    },
  );

  it('recognizes the server no-op acknowledgement without inventing a new revision', async () => {
    setPolicy.mockResolvedValue({ data: canonical(), error: null });
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    await screen.findByLabelText('Threshold');
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    await screen.findByText('Rule unchanged at policy revision 7.');
    expect(toast.success).toHaveBeenCalledWith('Approval rule is unchanged.');
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('refuses an unchanged acknowledgement when the submitted values changed', async () => {
    setPolicy.mockResolvedValue({ data: canonical(), error: null });
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    await screen.findByLabelText('Threshold');
    change('Threshold', '100.01');
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/not confirmed/i);
    expect(screen.queryByText(/Rule unchanged at policy revision/)).not.toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('serializes exact values against the displayed revision, then retains the saved receipt', async () => {
    const saved = canonical({
      policy_revision: 8,
      policy_hash: 'b'.repeat(64),
      currency: 'BHD',
      threshold_minor_units: 12345,
      required_approvals: 3,
    });
    getPolicy
      .mockResolvedValueOnce({ data: canonical(), error: null })
      .mockResolvedValue({ data: saved, error: null });
    setPolicy.mockResolvedValue({ data: saved, error: null });
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    await screen.findByLabelText('Threshold');
    change('Currency', 'BHD');
    change('Threshold', '123.45');
    change('Distinct approvers', '3');
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    await screen.findByText(/Saved policy revision 8/);
    expect(setPolicy).toHaveBeenCalledExactlyOnceWith({
      nonprofitId: 'org-a',
      entityType: 'invoice',
      currency: 'BHD',
      thresholdMinorUnits: 12345,
      requiredApprovals: 3,
      expectedPolicyRevision: 7,
    });
    expect(getPolicy).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalled();
  });

  it('accepts the policy storage bound independently of invoice int32 limits', async () => {
    setPolicy.mockResolvedValue({
      data: canonical({
        policy_revision: 8,
        policy_hash: 'b'.repeat(64),
        threshold_minor_units: Number.MAX_SAFE_INTEGER,
      }),
      error: null,
    });
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    await screen.findByLabelText('Threshold');
    change('Threshold', '90071992547409.91');
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    await waitFor(() =>
      expect(setPolicy).toHaveBeenCalledWith(
        expect.objectContaining({ thresholdMinorUnits: Number.MAX_SAFE_INTEGER }),
      ),
    );
  });

  it('refuses excess precision before making a request', async () => {
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    await screen.findByLabelText('Threshold');
    change('Threshold', '100.001');
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/two decimal places/);
    expect(setPolicy).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Threshold')).not.toBeDisabled();
    const saved = canonical({
      policy_revision: 8,
      policy_hash: 'b'.repeat(64),
      threshold_minor_units: 10001,
    });
    setPolicy.mockResolvedValue({ data: saved, error: null });
    getPolicy.mockResolvedValue({ data: saved, error: null });
    change('Threshold', '100.01');
    fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
    await screen.findByText(/Saved policy revision 8/);
    expect(setPolicy).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['40001', /changed|newer/i],
    ['42501', /access|permission/i],
  ] as const)(
    'keeps %s save refusal distinct and blocks blind resubmission',
    async (code, message) => {
      setPolicy.mockResolvedValue({
        data: null,
        error: Object.assign(new Error('Server refusal'), { code }),
      });
      render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
      await screen.findByLabelText('Threshold');
      fireEvent.click(screen.getByRole('button', { name: 'Save rule' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(message);
      expect(screen.getByRole('button', { name: 'Save rule' })).toBeDisabled();
      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalled();
    },
  );

  it('does not turn a denied read into defaults and reloads only on explicit retry', async () => {
    getPolicy.mockResolvedValueOnce({
      data: null,
      error: Object.assign(new Error('Forbidden'), { code: '42501' }),
    });
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/access|permission/i);
    expect(screen.queryByLabelText('Threshold')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reload rule' }));
    expect(await screen.findByLabelText('Threshold')).toHaveValue('100.00');
    expect(setPolicy).not.toHaveBeenCalled();
  });

  it('blocks differently scoped read responses', async () => {
    getPolicy.mockResolvedValue({ data: canonical({ nonprofit_id: 'org-b' }), error: null });
    render(<FinanceApprovalPolicyPanel nonprofitId="org-a" />);
    await screen.findByRole('alert');
    expect(screen.queryByLabelText('Threshold')).not.toBeInTheDocument();
    expect(setPolicy).not.toHaveBeenCalled();
  });
});
