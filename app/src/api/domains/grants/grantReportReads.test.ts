import { beforeEach, describe, expect, it, vi } from 'vitest';
import { grantReportReadsApi, REPORT_PAGE_SIZE } from './grantReportReads';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  rpc: vi.fn(),
  getUser: vi.fn(),
  transactions: vi.fn(),
}));
vi.mock('@api/client', () => ({
  default: { list: mocks.list, rpc: mocks.rpc, supabase: { auth: { getUser: mocks.getUser } } },
}));
vi.mock('../financials', () => ({
  financialsApi: { listTransactionsFiltered: mocks.transactions },
}));

const grant = {
  id: 'grant1',
  nonprofit_id: 'org1',
  status: 'awarded',
  title: 'Report grant',
  grant_name: null,
  funder_name: null,
  project_period_start: '2026-01-01',
  project_period_end: null,
  amount_awarded: 50000,
};
const allocation = {
  id: 'a1',
  nonprofit_id: 'org1',
  grant_id: 'grant1',
  program_id: null,
  allocated_amount: 0,
  status: 'approved',
  time_window_start: null,
  time_window_end: null,
};
const transaction = {
  id: 't1',
  nonprofit_id: 'org1',
  grant_id: null,
  allocation_id: null,
  program_id: null,
  transaction_date: null,
  amount: null,
  transaction_type: 'expense',
};
const outcome = {
  id: 'o1',
  nonprofit_id: 'org1',
  program_id: null,
  metric_name: 'People',
  metric_target: null,
  metric_achieved: 0,
  metric_unit: null,
  measurement_period: null,
  source_attribution: 'staff',
  notes: null,
};
const page = (data: unknown, count: unknown = 1) => ({ data, error: null, count, hasMore: false });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'actor1' } }, error: null });
  mocks.rpc.mockResolvedValue({ data: true, error: null });
  mocks.list.mockResolvedValue(
    page([{ nonprofit_id: 'org1', profile_id: 'actor1', status: 'active' }]),
  );
});

describe('complete report source authority', () => {
  it('requires all source capabilities and active organization membership', async () => {
    expect(await grantReportReadsApi.authorize('org1')).toEqual({ data: 'actor1', error: null });
    expect(mocks.rpc).toHaveBeenCalledWith('user_has_capability', {
      target_nonprofit_id: 'org1',
      required_cap: 'feature:financial_command_center',
    });
    expect(mocks.rpc).toHaveBeenCalledWith('user_has_capability', {
      target_nonprofit_id: 'org1',
      required_cap: 'feature:grant_orchestrator',
    });
    expect(mocks.rpc).toHaveBeenCalledWith('user_has_capability', {
      target_nonprofit_id: 'org1',
      required_cap: 'feature:impact_crm',
    });
    expect(mocks.list).toHaveBeenCalledWith(
      'nonprofit_team',
      { nonprofit_id: 'org1', profile_id: 'actor1', status: 'active' },
      expect.objectContaining({ select: 'nonprofit_id, profile_id, status', limit: 1 }),
    );
  });
  it('does not mistake a signed-out session for an empty report', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect((await grantReportReadsApi.authorize('org1')).error?.code).toBe('unauthenticated');
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.list).not.toHaveBeenCalled();
  });
  it.each(['financial_command_center', 'grant_orchestrator', 'impact_crm'])(
    'rejects missing %s access before declaring any source complete',
    async (capability) => {
      mocks.rpc.mockImplementation(async (_name, args: { required_cap: string }) => ({
        data: args.required_cap !== 'feature:' + capability,
        error: null,
      }));
      expect((await grantReportReadsApi.authorize('org1')).error?.code).toBe('forbidden');
      expect(mocks.list).not.toHaveBeenCalled();
    },
  );
  it('rejects a platform-admin bypass without active membership', async () => {
    mocks.list.mockResolvedValue(page([], 0));
    expect((await grantReportReadsApi.authorize('org1')).error?.code).toBe('forbidden');
  });
  it.each([
    { nonprofit_id: 'org2', profile_id: 'actor1', status: 'active' },
    { nonprofit_id: 'org1', profile_id: 'actor2', status: 'active' },
    { nonprofit_id: 'org1', profile_id: 'actor1', status: 'inactive' },
  ])('rejects a mismatched membership response', async (row) => {
    mocks.list.mockResolvedValue(page([row]));
    expect((await grantReportReadsApi.authorize('org1')).error?.code).toBe('invalid');
  });
  it('requires an actual boolean capability verdict', async () => {
    mocks.rpc.mockResolvedValue({ data: 'true', error: null });
    expect((await grantReportReadsApi.authorize('org1')).error?.code).toBe('invalid');
  });
  it('preserves auth transport failure as failure', async () => {
    mocks.getUser.mockRejectedValue(new Error('private transport information'));
    const result = await grantReportReadsApi.authorize('org1');
    expect(result.error?.code).toBe('failed');
    expect(result.error?.message).not.toContain('private');
  });
  it('does not treat a capability transport error as access denial or success', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error('network') });
    expect((await grantReportReadsApi.authorize('org1')).error?.code).toBe('failed');
    expect(mocks.list).not.toHaveBeenCalled();
  });
});

describe('canonical awarded-grant lookup', () => {
  it('uses both organization and grant ID without application or requested-amount substitution', async () => {
    mocks.list.mockResolvedValue(page([grant]));
    expect(await grantReportReadsApi.grant('org1', 'grant1')).toEqual({ data: grant, error: null });
    expect(mocks.list).toHaveBeenCalledWith(
      'nonprofit_grant_applications',
      { nonprofit_id: 'org1', id: 'grant1' },
      expect.objectContaining({ limit: 1, count: 'exact' }),
    );
    expect(mocks.list.mock.calls[0][2].select).not.toContain('amount_requested');
    expect(mocks.list.mock.calls[0][2].select).toContain('amount_awarded');
    expect(mocks.list.mock.calls[0][2].select).toContain('status');
  });
  it('distinguishes a proven absent grant from a failed lookup', async () => {
    mocks.list.mockResolvedValueOnce(page([], 0));
    expect(await grantReportReadsApi.grant('org1', 'missing')).toEqual({ data: null, error: null });
    mocks.list.mockResolvedValueOnce({ data: [], count: 0, error: { message: 'denied' } });
    expect((await grantReportReadsApi.grant('org1', 'missing')).error?.code).toBe('failed');
  });
  it.each([
    { ...grant, nonprofit_id: 'org2' },
    { ...grant, id: 'grant2' },
    { ...grant, title: 3 },
    { ...grant, status: 3 },
  ])('rejects a wrong identity or malformed grant', async (row) => {
    mocks.list.mockResolvedValue(page([row]));
    expect((await grantReportReadsApi.grant('org1', 'grant1')).error?.code).toBe('invalid');
  });
  it('does not claim absence from an uncounted empty result', async () => {
    mocks.list.mockResolvedValue(page([], null));
    expect((await grantReportReadsApi.grant('org1', 'grant1')).error).not.toBeNull();
  });
});

describe('counted source pages', () => {
  it.each([
    ['allocations', 'grant_allocations', allocation],
    ['programs', 'nonprofit_programs', { id: 'p1', nonprofit_id: 'org1', name: 'Program' }],
    ['outcomes', 'nonprofit_program_outcomes', outcome],
  ] as const)(
    'reads %s with explicit scope, exact count, and stable ordering',
    async (method, table, row) => {
      mocks.list.mockResolvedValue(page([row], 900));
      const result = await grantReportReadsApi[method]('org1', 100);
      expect(result).toEqual({ data: [row], count: 900, error: null });
      expect(mocks.list).toHaveBeenCalledWith(
        table,
        { nonprofit_id: 'org1' },
        expect.objectContaining({
          orderBy: 'id',
          ascending: true,
          limit: REPORT_PAGE_SIZE,
          offset: 100,
          count: 'exact',
        }),
      );
    },
  );
  it('keeps null dates, null amounts, and uncoded transactions for B01 to assess', async () => {
    mocks.transactions.mockResolvedValue(page([transaction], 1000));
    expect(await grantReportReadsApi.transactions('org1', 0)).toEqual({
      data: [transaction],
      count: 1000,
      error: null,
    });
    expect(mocks.transactions).toHaveBeenCalledWith(
      { nonprofit_id: 'org1' },
      expect.objectContaining({
        select: expect.stringContaining('allocation_id'),
        limit: 500,
        count: 'exact',
      }),
    );
  });
  it('preserves conflicting copies instead of choosing one source revision', async () => {
    const rows = [transaction, { ...transaction, grant_id: 'grant2', amount: 500 }];
    mocks.transactions.mockResolvedValue(page(rows, 2));
    expect((await grantReportReadsApi.transactions('org1', 0)).data).toEqual(rows);
  });
  it('keeps a missing exact count visible to the loader', async () => {
    mocks.transactions.mockResolvedValue(page([transaction], null));
    expect((await grantReportReadsApi.transactions('org1', 0)).count).toBeNull();
  });
  it.each([
    page(null, 0),
    page({}, 0),
    page([transaction], -1),
    page([{ ...transaction, nonprofit_id: 'org2' }]),
    page([{ ...transaction, amount: '50' }]),
    page([{ ...transaction, amount: Number.NaN }]),
    page([{ ...transaction, transaction_date: undefined }]),
  ])('rejects malformed or foreign source responses', async (response) => {
    mocks.transactions.mockResolvedValue(response);
    const result = await grantReportReadsApi.transactions('org1', 0);
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe('invalid');
  });
  it('does not reinterpret a failed page as a complete empty page', async () => {
    mocks.transactions.mockResolvedValue({ data: [], count: 0, error: new Error('query failed') });
    expect((await grantReportReadsApi.transactions('org1', 0)).error?.code).toBe('failed');
  });
  it('rejects responses beyond the requested bound', async () => {
    mocks.transactions.mockResolvedValue(
      page(
        Array.from({ length: 501 }, (_, i) => ({
          ...transaction,
          id: 't' + i,
        })),
        501,
      ),
    );
    expect((await grantReportReadsApi.transactions('org1', 0)).error?.code).toBe('invalid');
  });
  it.each([-1, 0.5, Number.NaN])('rejects invalid offset %s before querying', async (offset) => {
    expect((await grantReportReadsApi.transactions('org1', offset)).error?.code).toBe('invalid');
    expect(mocks.transactions).not.toHaveBeenCalled();
  });
  it('rejects an empty organization before querying', async () => {
    expect((await grantReportReadsApi.programs('', 0)).error?.code).toBe('invalid');
    expect(mocks.list).not.toHaveBeenCalled();
  });
});
