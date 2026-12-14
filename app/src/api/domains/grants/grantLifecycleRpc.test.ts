import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockRpc } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
}));

vi.mock('@api/client', () => ({
  default: {
    rpc: (name: string, params: Record<string, unknown>) => mockRpc(name, params),
  },
}));

import {
  grantLifecycleRpcApi,
  recordGrantAwardRpc,
  submitGrantApplicationRpc,
} from './grantLifecycleRpc';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('submitGrantApplicationRpc', () => {
  it('rejects blank organization or application identifiers before calling RPC', async () => {
    const res = await submitGrantApplicationRpc({
      nonprofitId: '  ',
      applicationId: 'app-1',
      method: 'portal',
    });
    expect(res.data).toBeNull();
    expect(res.error?.message).toMatch(/Organization and application identifiers are required/);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('calls submit_grant_application and normalizes application, submission, and milestone receipts', async () => {
    mockRpc.mockResolvedValue({
      data: {
        application: {
          id: 'app-1',
          nonprofit_id: 'org-1',
          status: 'submitted',
          funder_name: 'James Irvine Foundation',
          title: 'Youth Arts 2027',
          grant_name: 'Youth Arts 2027',
          submitted_date: '2026-12-01T00:00:00Z',
          approved_by_user: 'user-1',
          approved_at: '2026-11-30T23:00:00Z',
          amount_requested: 75000,
        },
        submission: {
          id: 'sub-1',
          application_id: 'app-1',
          method: 'portal',
          submitted_at: '2026-12-01T00:00:00Z',
          confirmation_number: 'CONF-101',
          package_hash: 'deadbeef1234',
          actor_id: 'user-1',
          order_index: 0,
          created_at: '2026-12-01T00:00:00Z',
        },
        milestone: {
          id: 'ms-1',
          application_id: 'app-1',
          title: 'Funder decision follow-up',
          due_date: '2027-03-15',
          status: 'pending',
        },
      },
      error: null,
    });

    const res = await grantLifecycleRpcApi.submitApplication({
      nonprofitId: ' org-1 ',
      applicationId: ' app-1 ',
      method: 'portal',
      packageHash: ' deadbeef1234 ',
      confirmationNumber: ' CONF-101 ',
      followUpDueDate: '2027-03-15',
    });

    expect(mockRpc).toHaveBeenCalledWith('submit_grant_application', {
      p_nonprofit_id: 'org-1',
      p_application_id: 'app-1',
      p_method: 'portal',
      p_package_hash: 'deadbeef1234',
      p_confirmation_number: 'CONF-101',
      p_follow_up_due_date: '2027-03-15',
    });
    expect(res.error).toBeNull();
    expect(res.data?.application.status).toBe('submitted');
    expect(res.data?.submission.confirmationNumber).toBe('CONF-101');
    expect(res.data?.milestone?.title).toBe('Funder decision follow-up');
  });

  it('surfaces server-side approver gate errors and rejects incomplete receipts', async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: {
        message: 'Named human approval in Review and Approval is required before submitting.',
      },
    });

    const denied = await submitGrantApplicationRpc({
      nonprofitId: 'org-1',
      applicationId: 'app-1',
      method: 'email',
    });
    expect(denied.data).toBeNull();
    expect(denied.error?.message).toMatch(/Named human approval/);

    mockRpc.mockResolvedValueOnce({
      data: { application: { id: 'app-1', nonprofit_id: 'org-1' }, submission: null },
      error: null,
    });
    const incomplete = await submitGrantApplicationRpc({
      nonprofitId: 'org-1',
      applicationId: 'app-1',
      method: 'email',
    });
    expect(incomplete.data).toBeNull();
    expect(incomplete.error?.message).toMatch(/incomplete record/i);
  });
});

describe('recordGrantAwardRpc', () => {
  it('validates nonprofitId and positive amountAwarded locally before calling RPC', async () => {
    const noOrg = await recordGrantAwardRpc({
      nonprofitId: '',
      amountAwarded: 50000,
      restriction: 'unrestricted',
    });
    expect(noOrg.error?.message).toMatch(/Organization identifier is required/);

    const badAmount = await recordGrantAwardRpc({
      nonprofitId: 'org-1',
      amountAwarded: 0,
      restriction: 'unrestricted',
    });
    expect(badAmount.error?.message).toMatch(/positive award amount/);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('calls record_grant_award and parses application, fund, transaction, and milestones', async () => {
    mockRpc.mockResolvedValue({
      data: {
        application: {
          id: 'app-1',
          nonprofit_id: 'org-1',
          status: 'awarded',
          funder_name: 'Weingart Foundation',
          title: 'Community Youth Initiative',
          grant_name: 'Community Youth Initiative',
          amount_requested: 100000,
          amount_awarded: '100000.00',
          restriction_type: 'temporarily_restricted',
          fund_id: 'fund-1',
          decision_date: '2027-01-15T00:00:00Z',
          project_period_start: '2027-02-01',
          project_period_end: '2028-01-31',
        },
        fund: {
          id: 'fund-1',
          nonprofit_id: 'org-1',
          name: 'Community Youth Initiative',
          type: 'temporarily',
          balance: '100000.00',
          net_asset_class: 'with_donor_restrictions',
          restriction_type: 'purpose',
        },
        transaction: {
          id: 'tx-1',
          nonprofit_id: 'org-1',
          source: 'grant',
          external_id: 'grant-award:app-1',
          transaction_type: 'income',
          transaction_date: '2027-01-15',
          amount: '100000.00',
          currency: 'USD',
          fund_type: 'temporarily_restricted',
          category: 'grant_revenue',
          grant_id: 'app-1',
          status: 'approved',
        },
        milestones: [
          {
            id: 'ms-9',
            application_id: 'app-1',
            title: 'Weingart Foundation compliance report (Program Restricted)',
            description: 'Restriction: Program Restricted',
            due_date: '2028-02-28',
            status: 'pending',
          },
        ],
      },
      error: null,
    });

    const res = await grantLifecycleRpcApi.recordAward({
      nonprofitId: 'org-1',
      applicationId: 'app-1',
      funderName: 'Weingart Foundation',
      title: 'Community Youth Initiative',
      amountAwarded: 100000,
      restriction: 'program_restricted',
      awardDate: '2027-01-15',
      projectPeriodStart: '2027-02-01',
      projectPeriodEnd: '2028-01-31',
      reportDueDate: '2028-02-28',
    });

    expect(mockRpc).toHaveBeenCalledWith('record_grant_award', {
      p_nonprofit_id: 'org-1',
      p_award: expect.objectContaining({
        application_id: 'app-1',
        funder_name: 'Weingart Foundation',
        amount_awarded: 100000,
        restriction: 'program_restricted',
        award_date: '2027-01-15',
        project_period_start: '2027-02-01',
        project_period_end: '2028-01-31',
        report_due_date: '2028-02-28',
      }),
    });
    expect(res.error).toBeNull();
    expect(res.data?.fund.balance).toBe(100000);
    expect(res.data?.fund.restriction_type).toBe('purpose');
    expect(res.data?.transaction.external_id).toBe('grant-award:app-1');
    expect(res.data?.milestones).toHaveLength(1);
  });

  it('handles thrown exceptions and incomplete ledger payloads cleanly', async () => {
    mockRpc.mockRejectedValueOnce(new Error('Network disconnected'));
    const failed = await recordGrantAwardRpc({
      nonprofitId: 'org-1',
      amountAwarded: 25000,
      restriction: 'time_restricted',
      milestones: [{ title: 'Interim progress report', due_date: '2027-09-01' }],
    });
    expect(failed.data).toBeNull();
    expect(failed.error?.message).toBe('Network disconnected');

    mockRpc.mockResolvedValueOnce({
      data: { application: { id: 'app-1', nonprofit_id: 'org-1' }, fund: null, transaction: null },
      error: null,
    });
    const incomplete = await recordGrantAwardRpc({
      nonprofitId: 'org-1',
      amountAwarded: 25000,
      restriction: 'time_restricted',
    });
    expect(incomplete.data).toBeNull();
    expect(incomplete.error?.message).toMatch(/incomplete ledger record/i);
  });
});
