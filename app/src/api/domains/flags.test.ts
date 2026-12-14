import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The insert carries exactly the columns the authenticated grant names and the
 * caller's reporter id, and a refusal writes nothing; the reads name their
 * columns and order newest first; the two RPCs map their arguments by name.
 * Against a client mock that records every call.
 */
const calls: { table: string; op: string; args: unknown[] }[] = [];
const rpc = vi.fn();
let queryRows: Record<string, unknown[]> = {};
let queryError: Error | null = null;

function builder(table: string) {
  const chain: Record<string, unknown> = {};
  for (const op of ['insert', 'select', 'eq', 'is', 'in', 'order', 'limit']) {
    chain[op] = (...args: unknown[]) => {
      calls.push({ table, op, args });
      return chain;
    };
  }
  chain.single = () => Promise.resolve({ data: { id: 'flag-1' }, error: null });
  return chain;
}

vi.mock('@api/client', () => ({
  default: {
    supabase: { from: () => builder('bug_reports') },
    // Like ApiClient.query: the builder runs, then rows or an empty list with the error.
    query: async (table: string, fn: (q: unknown) => unknown) => {
      fn(builder(table));
      return queryError
        ? { data: [], error: queryError }
        : { data: queryRows[table] ?? [], error: null };
    },
    rpc: (...args: unknown[]) => rpc(...args),
  },
}));

const { FLAG_LINE_MAX, flagsApi } = await import('./flags');
const has = (table: string, op: string, args: unknown[]) =>
  expect(calls).toContainEqual({ table, op, args });
const base = {
  nonprofitId: 'org-1',
  reporterId: 'user-1',
  severity: 'stuck' as const,
  line: 'The card says Sep 31',
  evidence: { route: '/dashboard', release: 'abc' },
  creditOptIn: true,
};

beforeEach(() => {
  calls.length = 0;
  rpc.mockReset().mockResolvedValue({ data: null, error: null });
  queryRows = {};
  queryError = null;
});

describe('flagsApi.createFlag', () => {
  it('inserts exactly the granted columns as the caller and returns the id', async () => {
    expect(await flagsApi.createFlag(base)).toEqual({ data: { id: 'flag-1' }, error: null });
    expect(calls).toEqual([
      {
        table: 'bug_reports',
        op: 'insert',
        args: [
          {
            nonprofit_id: 'org-1',
            reporter_id: 'user-1',
            severity: 'stuck',
            line: 'The card says Sep 31',
            evidence: { route: '/dashboard', release: 'abc' },
            credit_opt_in: true,
          },
        ],
      },
      { table: 'bug_reports', op: 'select', args: ['id'] },
    ]);
  });

  it('refuses without a reporter, an organization or a line, and writes nothing', async () => {
    const message = async (input: typeof base) => (await flagsApi.createFlag(input)).error?.message;
    expect(await message({ ...base, reporterId: '' })).toBe('Not signed in');
    expect(await message({ ...base, nonprofitId: '' })).toBe('Pick an organization first');
    expect(await message({ ...base, line: '   ' })).toBe('Say what happened first');
    expect(calls).toHaveLength(0);
  });

  it('refuses a line over the cap and a severity outside the four, and writes nothing', async () => {
    const message = async (input: typeof base) => (await flagsApi.createFlag(input)).error?.message;
    expect(await message({ ...base, line: 'x'.repeat(FLAG_LINE_MAX + 1) })).toBe(
      'Keep it under 500 characters',
    );
    const wrong = { ...base, severity: 'urgent' as unknown as typeof base.severity };
    expect(await message(wrong)).toBe('Pick how bad it is');
    expect(calls).toHaveLength(0);
    expect(
      (await flagsApi.createFlag({ ...base, line: `  ${'y'.repeat(FLAG_LINE_MAX)}  ` })).data,
    ).toEqual({ id: 'flag-1' });
  });
});

describe('flagsApi.listMyFlags', () => {
  it('reads the org flags newest first by the named columns, with their trails oldest first', async () => {
    queryRows = {
      bug_reports: [{ id: 'f-2' }, { id: 'f-1' }],
      bug_report_trail: [
        { id: 1, report_id: 'f-1', label: 'received' },
        { id: 2, report_id: 'f-2', label: 'received' },
        { id: 3, report_id: 'f-2', label: 'seen' },
      ],
    };
    const res = await flagsApi.listMyFlags('org-1');
    expect(res.error).toBeNull();
    expect(res.data?.map((f) => f.flag.id)).toEqual(['f-2', 'f-1']);
    expect(res.data?.[0].trail.map((t) => t.label)).toEqual(['received', 'seen']);
    expect(res.data?.[1].trail.map((t) => t.label)).toEqual(['received']);
    has('bug_reports', 'select', [
      'id, reporter_id, severity, line, status, incident_id, created_at',
    ]);
    has('bug_reports', 'eq', ['nonprofit_id', 'org-1']);
    has('bug_reports', 'is', ['deleted_at', null]);
    has('bug_reports', 'order', ['created_at', { ascending: false }]);
    has('bug_reports', 'limit', [100]);
    has('bug_report_trail', 'select', ['id, report_id, label, note, at']);
    has('bug_report_trail', 'in', ['report_id', ['f-2', 'f-1']]);
    has('bug_report_trail', 'order', ['at', { ascending: true }]);
    // The tiebreaker follows `at`, and the read carries its own bound: the
    // client's default (1000 rows) would trim the newest lines first.
    const trailOrders = calls.filter((c) => c.table === 'bug_report_trail' && c.op === 'order');
    expect(trailOrders.map((c) => c.args[0])).toEqual(['at', 'id']);
    has('bug_report_trail', 'order', ['id', { ascending: true }]);
    has('bug_report_trail', 'limit', [2400]);
  });

  it('sizes the trail bound to the flags asked for', async () => {
    queryRows = { bug_reports: [{ id: 'f-1' }], bug_report_trail: [] };
    await flagsApi.listMyFlags('org-1', 10);
    has('bug_reports', 'limit', [10]);
    has('bug_report_trail', 'limit', [240]);
  });

  it('skips the trail read when the org has no flags, and surfaces a failed read as the error', async () => {
    expect(await flagsApi.listMyFlags('org-1')).toEqual({ data: [], error: null });
    expect(calls.some((c) => c.table === 'bug_report_trail')).toBe(false);
    queryError = new Error('permission denied');
    expect(await flagsApi.listMyFlags('org-1')).toEqual({ data: null, error: queryError });
  });
});

describe('flagsApi.closeFlag', () => {
  it('maps onto bug_report_close(p_report_id, p_confirmed) for both words', async () => {
    await flagsApi.closeFlag('f-1', true);
    expect(rpc).toHaveBeenLastCalledWith('bug_report_close', {
      p_report_id: 'f-1',
      p_confirmed: true,
    });
    await flagsApi.closeFlag('f-1', false);
    expect(rpc).toHaveBeenLastCalledWith('bug_report_close', {
      p_report_id: 'f-1',
      p_confirmed: false,
    });
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});

describe('flagsApi.incidentCounts', () => {
  it('reads the one row from bug_report_incident_counts, and null when the flag has no incident', async () => {
    rpc.mockResolvedValueOnce({
      data: [{ report_count: 3, org_count: 2, status: 'open' }],
      error: null,
    });
    expect(await flagsApi.incidentCounts('f-1')).toEqual({
      data: { report_count: 3, org_count: 2, status: 'open' },
      error: null,
    });
    expect(rpc).toHaveBeenLastCalledWith('bug_report_incident_counts', { p_report_id: 'f-1' });
    rpc.mockResolvedValueOnce({ data: [], error: null });
    expect(await flagsApi.incidentCounts('f-2')).toEqual({ data: null, error: null });
    const refused = new Error('insufficient_privilege');
    rpc.mockResolvedValueOnce({ data: null, error: refused });
    expect(await flagsApi.incidentCounts('f-3')).toEqual({ data: null, error: refused });
  });
});
