import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FinanceApprovalEntityType } from '@api/domains/approvals';
import { useFinanceApprovalPolicy } from './useFinanceApprovalPolicy';

const apiMocks = vi.hoisted(() => ({
  getPolicy: vi.fn(),
  setPolicy: vi.fn(),
}));
const toastMocks = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}));

vi.mock('@api/domains/approvals', () => ({
  financeApprovalApi: apiMocks,
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMocks,
}));

const ENTITY_TYPE = 'vendor_invoice' as FinanceApprovalEntityType;
const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

describe('useFinanceApprovalPolicy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads policy access, confirms a new revision on save, and refreshes', async () => {
    const initial = {
      nonprofit_id: 'org-1',
      entity_type: ENTITY_TYPE,
      policy_revision: 1,
      policy_hash: HASH_A,
      currency: 'USD',
      threshold_minor_units: 50000,
      required_approvals: 1,
      distinct_approvers: true,
      can_manage_policy: true,
    };
    const saved = {
      ...initial,
      policy_revision: 2,
      policy_hash: HASH_B,
      threshold_minor_units: 100000,
      required_approvals: 2,
    };

    apiMocks.getPolicy.mockResolvedValueOnce({ data: initial, error: null });
    apiMocks.setPolicy.mockResolvedValueOnce({ data: saved, error: null });
    apiMocks.getPolicy.mockResolvedValueOnce({ data: saved, error: null });

    const { result } = renderHook(() =>
      useFinanceApprovalPolicy({ nonprofitId: 'org-1', entityType: ENTITY_TYPE }),
    );

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.access?.canManage).toBe(true);

    await act(async () => {
      await result.current.save({ currency: 'USD', threshold: '1000.00', approvers: '2' });
    });

    expect(apiMocks.setPolicy).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      entityType: ENTITY_TYPE,
      currency: 'USD',
      thresholdMinorUnits: 100000,
      requiredApprovals: 2,
      expectedPolicyRevision: 1,
    });
    expect(toastMocks.success).toHaveBeenCalledWith('Approval rule saved.');
    expect(result.current.receipt?.policy.policy_revision).toBe(2);
  });

  it('surfaces load errors cleanly when policy read is denied', async () => {
    apiMocks.getPolicy.mockResolvedValueOnce({
      data: null,
      error: { code: '42501', message: 'Forbidden' },
    });

    const { result } = renderHook(() =>
      useFinanceApprovalPolicy({ nonprofitId: 'org-1', entityType: ENTITY_TYPE }),
    );

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.error).toContain('Finance policy access was denied');
  });
});
