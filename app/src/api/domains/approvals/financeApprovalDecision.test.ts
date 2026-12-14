import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@api/client', () => ({
  default: { rpc: vi.fn(), update: vi.fn(), create: vi.fn(), query: vi.fn(), list: vi.fn() },
}));

import api from '@api/client';
import { financialsApi } from '../financials';
import { recordFinanceDecision } from './financeApprovalDecision';

const rpc = vi.mocked(api.rpc);
const update = vi.mocked(api.update);

const state = (over: Record<string, unknown> = {}) => ({
  nonprofit_id: 'np-1',
  entity_type: 'invoice',
  entity_id: 'inv-1',
  revision: 3,
  content_hash: 'hash-3',
  policy_revision: 2,
  policy_hash: 'policy-2',
  approved: true,
  rejected: false,
  approval_count: 1,
  required_approvals: 1,
  block_reason: null,
  ...over,
});

// Parameter names of the live signature, read 2026-11-25 by pg_get_functiondef:
// record_finance_approval(text,text,uuid,bigint,text,bigint,text,text,text)
const LIVE_RECORD_PARAMS = [
  'p_nonprofit_id',
  'p_entity_type',
  'p_entity_id',
  'p_expected_revision',
  'p_expected_content_hash',
  'p_expected_policy_revision',
  'p_expected_policy_hash',
  'p_decision',
  'p_notes',
].sort();

beforeEach(() => {
  rpc.mockReset();
  update.mockReset();
});

describe('recordFinanceDecision', () => {
  it('approves an invoice through the RPC pinned to the state it read, never a status write', async () => {
    rpc
      .mockResolvedValueOnce({ data: state(), error: null })
      .mockResolvedValueOnce({ data: state(), error: null });
    const res = await financialsApi.approveInvoice('np-1', 'inv-1');
    expect(res.error).toBeNull();
    expect(rpc).toHaveBeenNthCalledWith(1, 'get_finance_approval_state', {
      p_nonprofit_id: 'np-1',
      p_entity_type: 'invoice',
      p_entity_id: 'inv-1',
    });
    const [name, params] = rpc.mock.calls[1];
    expect(name).toBe('record_finance_approval');
    expect(Object.keys(params as object).sort()).toEqual(LIVE_RECORD_PARAMS);
    expect(params).toMatchObject({
      p_expected_revision: 3,
      p_expected_content_hash: 'hash-3',
      p_expected_policy_revision: 2,
      p_expected_policy_hash: 'policy-2',
      p_decision: 'approve',
      p_notes: null,
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('approves an expense request with its note through the RPC', async () => {
    const s = state({ entity_type: 'expense_request', entity_id: 'req-1' });
    rpc
      .mockResolvedValueOnce({ data: s, error: null })
      .mockResolvedValueOnce({ data: s, error: null });
    await financialsApi.approveExpenseRequest('np-1', 'req-1', ' ok to buy ');
    expect(rpc.mock.calls[1][1]).toMatchObject({
      p_entity_type: 'expense_request',
      p_decision: 'approve',
      p_notes: 'ok to buy',
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects an expense request through the RPC pinned to the state it read, never a status write', async () => {
    const read = state({ entity_type: 'expense_request', entity_id: 'req-1' });
    const recorded = state({
      entity_type: 'expense_request',
      entity_id: 'req-1',
      approved: false,
      rejected: true,
    });
    rpc.mockResolvedValueOnce({ data: read, error: null }).mockResolvedValueOnce({
      data: recorded,
      error: null,
    });
    const res = await financialsApi.rejectExpenseRequest('np-1', 'req-1', 'over budget');
    expect(res.error).toBeNull();
    expect(res.data?.rejected).toBe(true);
    const [name, params] = rpc.mock.calls[1];
    expect(name).toBe('record_finance_approval');
    expect(params).toMatchObject({
      p_entity_type: 'expense_request',
      p_decision: 'reject',
      p_notes: 'over budget',
      p_expected_revision: 3,
      p_expected_content_hash: 'hash-3',
      p_expected_policy_revision: 2,
      p_expected_policy_hash: 'policy-2',
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('refuses a rejection without a reason before calling the database', async () => {
    const res = await financialsApi.rejectExpenseRequest('np-1', 'req-1', '  ');
    expect(res.error?.message).toBe('A rejection needs a reason.');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('refuses when the state read belongs to another record', async () => {
    rpc.mockResolvedValueOnce({ data: state({ entity_id: 'inv-2' }), error: null });
    const res = await recordFinanceDecision(
      { nonprofitId: 'np-1', entityType: 'invoice', entityId: 'inv-1' },
      'approve',
    );
    expect(res.error?.message).toMatch(/does not match/);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('surfaces the policy block reason instead of recording', async () => {
    rpc.mockResolvedValueOnce({ data: state({ block_reason: 'Currency mismatch.' }), error: null });
    const res = await recordFinanceDecision(
      { nonprofitId: 'np-1', entityType: 'invoice', entityId: 'inv-1' },
      'approve',
    );
    expect(res.error?.message).toBe('Currency mismatch.');
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
