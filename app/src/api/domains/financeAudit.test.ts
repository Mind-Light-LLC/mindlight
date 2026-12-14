import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@api/client', () => ({ default: { query: vi.fn() } }));
import client from '@api/client';
import { FINANCE_AUDIT_SOURCE, financeAuditApi, receiptFromRow } from './financeAudit';

const query = vi.mocked(client.query);

type Call = { method: string; args: unknown[] };

/** Runs the builder against a recorder so every filter can be asserted. */
function record(rows: unknown[]) {
  const calls: Call[] = [];
  query.mockImplementation(async (_table, build) => {
    const recorder: Record<string, unknown> = new Proxy(
      {},
      {
        get:
          (_target, method: string) =>
          (...args: unknown[]) => {
            calls.push({ method, args });
            return recorder;
          },
      },
    );
    build(recorder);
    return { data: rows, error: null, count: rows.length, hasMore: false };
  });
  return calls;
}

const receipt = {
  id: 'r-1',
  created_at: '2026-09-11T20:00:00.000Z',
  user_id: 'u-1',
  nonprofit_id: 'org-a',
  action: 'vendor_invoices_update',
  status: 'completed',
  original_data: { amount: 1234 },
  proposed_data: { amount: 4321 },
  actor_kind: 'human',
  metadata: {
    source: FINANCE_AUDIT_SOURCE,
    entity_type: 'vendor_invoices',
    entity_id: 'inv-1',
    changed_fields: ['amount'],
    excluded_fields: ['raw_data'],
  },
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('financeAuditApi.list', () => {
  it('reads audit_logs for one organization, stamped by the finance trigger, newest first', async () => {
    const calls = record([receipt]);
    const { data, error } = await financeAuditApi.list({ nonprofitId: 'org-a' });
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(query.mock.calls[0][0]).toBe('audit_logs');
    expect(calls).toContainEqual({ method: 'eq', args: ['nonprofit_id', 'org-a'] });
    expect(calls).toContainEqual({
      method: 'eq',
      args: ['metadata->>source', FINANCE_AUDIT_SOURCE],
    });
    expect(calls).toContainEqual({ method: 'order', args: ['created_at', { ascending: false }] });
    expect(calls).toContainEqual({ method: 'limit', args: [100] });
    expect(calls.some((c) => c.method === 'eq' && c.args[0] === 'metadata->>entity_type')).toBe(
      false,
    );
  });

  it('narrows by table and inclusive calendar dates when asked', async () => {
    const calls = record([]);
    await financeAuditApi.list({
      nonprofitId: 'org-a',
      table: 'budgets',
      from: '2026-09-01',
      to: '2026-09-11',
      limit: 20,
    });
    expect(calls).toContainEqual({ method: 'eq', args: ['metadata->>entity_type', 'budgets'] });
    expect(calls).toContainEqual({
      method: 'gte',
      args: ['created_at', '2026-09-01T00:00:00.000Z'],
    });
    expect(calls).toContainEqual({
      method: 'lte',
      args: ['created_at', '2026-09-11T23:59:59.999Z'],
    });
    expect(calls).toContainEqual({ method: 'limit', args: [20] });
  });

  it('refuses a table outside the audited seven and a malformed date before any read', async () => {
    record([]);
    const bad = await financeAuditApi.list({
      nonprofitId: 'org-a',
      table: 'profiles' as unknown as 'budgets',
    });
    expect(bad.error?.message).toMatch(/not part of the finance audit/);
    const badDate = await financeAuditApi.list({ nonprofitId: 'org-a', from: '9/1/2026' });
    expect(badDate.error?.message).toMatch(/calendar dates/);
    expect(query).not.toHaveBeenCalled();
  });

  it("drops rows that are not this organization's finance receipts instead of showing them", async () => {
    record([
      receipt,
      { ...receipt, id: 'other-org', nonprofit_id: 'org-b' },
      { ...receipt, id: 'not-finance', metadata: { ...receipt.metadata, source: 'legacy-manual' } },
      { ...receipt, id: 'no-metadata', metadata: null },
    ]);
    const { data } = await financeAuditApi.list({ nonprofitId: 'org-a' });
    expect(data?.map((r) => r.id)).toEqual(['r-1']);
  });

  it('returns a read failure as an error, never as an empty trail', async () => {
    query.mockResolvedValue({
      data: null,
      error: new Error('permission denied'),
      count: 0,
      hasMore: false,
    });
    const { data, error } = await financeAuditApi.list({ nonprofitId: 'org-a' });
    expect(data).toBeNull();
    expect(error?.message).toBe('permission denied');
  });
});

describe('receiptFromRow', () => {
  it('keeps the images and the changed fields, and tolerates nulls', () => {
    const parsed = receiptFromRow({ ...receipt, user_id: null, original_data: null }, 'org-a');
    expect(parsed).toMatchObject({
      id: 'r-1',
      user_id: null,
      original_data: null,
      proposed_data: { amount: 4321 },
      metadata: { entity_type: 'vendor_invoices', entity_id: 'inv-1', changed_fields: ['amount'] },
    });
  });
});
