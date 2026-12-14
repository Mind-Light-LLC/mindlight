import { describe, expect, it, vi } from 'vitest';
import { loadGrantReportSources, REPORT_MAX_PAGES } from './grantReportLoader';
import type {
  GrantReportReads,
  GrantReportPage,
  GrantReportTransaction,
  GrantReportEligibleGrant,
} from './grantReportReads';

vi.mock('@api/client', () => ({ default: {} }));
vi.mock('../financials', () => ({ financialsApi: {} }));

const scope = { nonprofitId: 'org1', grantId: 'grant1' };
const grant: GrantReportEligibleGrant = {
  id: 'grant1',
  nonprofit_id: 'org1',
  status: 'awarded',
  title: 'Grant',
  grant_name: null,
  funder_name: null,
  project_period_start: null,
  project_period_end: null,
};
const expense = (id = 't1'): GrantReportTransaction => ({
  id,
  nonprofit_id: 'org1',
  grant_id: 'grant1',
  allocation_id: 'a1',
  program_id: 'p1',
  transaction_date: '2026-06-01',
  amount: 5000,
  transaction_type: 'expense',
});
const page = <T>(data: T[], count = data.length): GrantReportPage<T> => ({
  data,
  count,
  error: null,
});
const failure = { code: 'failed' as const, message: 'Source could not be read.' };
function port() {
  return {
    authorize: vi
      .fn<GrantReportReads['authorize']>()
      .mockResolvedValue({ data: 'actor1', error: null }),
    grant: vi.fn<GrantReportReads['grant']>().mockResolvedValue({ data: grant, error: null }),
    allocations: vi.fn<GrantReportReads['allocations']>().mockResolvedValue(page([])),
    transactions: vi.fn<GrantReportReads['transactions']>().mockResolvedValue(page([])),
    programs: vi.fn<GrantReportReads['programs']>().mockResolvedValue(page([])),
    outcomes: vi.fn<GrantReportReads['outcomes']>().mockResolvedValue(page([])),
  };
}

describe('authorized report load', () => {
  it('returns complete empty datasets only after counted reads and authorization checks', async () => {
    const reads = port();
    const result = await loadGrantReportSources(scope, reads);
    expect(result.status).toBe('complete');
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({
      ...scope,
      grant,
      allocations: [],
      transactions: [],
      programs: [],
      outcomes: [],
      allocationRead: 'complete',
      transactionRead: 'complete',
      programRead: 'complete',
      outcomeRead: 'complete',
    });
    expect(reads.authorize).toHaveBeenCalledTimes(2);
    expect(reads.grant).toHaveBeenCalledWith('org1', 'grant1');
    expect(result.observation.consistency).toBe('independent-pages');
    expect(Number.isFinite(Date.parse(result.observation.startedAt))).toBe(true);
    expect(Number.isFinite(Date.parse(result.observation.finishedAt))).toBe(true);
  });
  it('stops before data reads when unauthorized', async () => {
    const reads = port();
    reads.authorize.mockResolvedValue({
      data: null,
      error: { code: 'forbidden', message: 'No access.' },
    });
    const result = await loadGrantReportSources(scope, reads);
    expect(result.status).toBe('failed');
    expect(result.data).toBeNull();
    expect(reads.grant).not.toHaveBeenCalled();
    expect(reads.transactions).not.toHaveBeenCalled();
  });
  it('pins the original scope when a caller changes its request during loading', async () => {
    const reads = port();
    const request = { ...scope };
    reads.authorize.mockImplementationOnce(async () => {
      request.nonprofitId = 'org2';
      request.grantId = 'grant2';
      return { data: 'actor1', error: null };
    });
    const result = await loadGrantReportSources(request, reads);
    expect(reads.grant).toHaveBeenCalledWith('org1', 'grant1');
    expect(result.data).toMatchObject(scope);
    expect(reads.authorize.mock.calls).toEqual([['org1'], ['org1']]);
  });
  it('distinguishes grant absence from lookup failure', async () => {
    const reads = port();
    reads.grant.mockResolvedValueOnce({ data: null, error: null });
    expect((await loadGrantReportSources(scope, reads)).status).toBe('missing');
    reads.grant.mockResolvedValueOnce({ data: null, error: failure });
    expect((await loadGrantReportSources(scope, reads)).status).toBe('failed');
    expect(reads.transactions).not.toHaveBeenCalled();
  });
  it.each(['draft', 'submitted', null])(
    'stops before source reads when the selected grant is not awarded: %s',
    async (status) => {
      const reads = port();
      reads.grant.mockResolvedValueOnce({ data: { ...grant, status }, error: null });
      const result = await loadGrantReportSources(scope, reads);
      expect(result.status).toBe('failed');
      expect(result.error?.code).toBe('invalid');
      expect(result.error?.message).toMatch(/awarded/i);
      expect(reads.allocations).not.toHaveBeenCalled();
      expect(reads.transactions).not.toHaveBeenCalled();
      expect(reads.programs).not.toHaveBeenCalled();
      expect(reads.outcomes).not.toHaveBeenCalled();
      expect(reads.authorize).toHaveBeenCalledTimes(2);
    },
  );
  it('accepts the awarded status after harmless text normalization', async () => {
    const reads = port();
    reads.grant.mockResolvedValueOnce({ data: { ...grant, status: ' Awarded ' }, error: null });
    expect((await loadGrantReportSources(scope, reads)).status).toBe('complete');
  });
  it('rechecks authorization before declaring an RLS-filtered grant absent', async () => {
    const reads = port();
    reads.grant.mockResolvedValue({ data: null, error: null });
    reads.authorize.mockResolvedValueOnce({ data: 'actor1', error: null });
    reads.authorize.mockResolvedValueOnce({ data: null, error: failure });
    expect((await loadGrantReportSources(scope, reads)).status).toBe('failed');
  });
  it('rejects a foreign grant returned by the read adapter', async () => {
    const reads = port();
    reads.grant.mockResolvedValue({ data: { ...grant, nonprofit_id: 'org2' }, error: null });
    const result = await loadGrantReportSources(scope, reads);
    expect(result.status).toBe('failed');
    expect(result.data).toBeNull();
    expect(reads.transactions).not.toHaveBeenCalled();
  });
  it('discards report data if access is revoked during loading', async () => {
    const reads = port();
    reads.authorize.mockResolvedValueOnce({ data: 'actor1', error: null });
    reads.authorize.mockResolvedValueOnce({
      data: null,
      error: { code: 'forbidden', message: 'Revoked.' },
    });
    reads.transactions.mockResolvedValue(page([expense()]));
    const result = await loadGrantReportSources(scope, reads);
    expect(result.status).toBe('failed');
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe('forbidden');
  });
  it('discards data if the session changes to another actor', async () => {
    const reads = port();
    reads.authorize.mockResolvedValueOnce({ data: 'actor1', error: null });
    reads.authorize.mockResolvedValueOnce({ data: 'actor2', error: null });
    expect((await loadGrantReportSources(scope, reads)).data).toBeNull();
  });
  it('turns unexpected adapter rejection into a failed result', async () => {
    const reads = port();
    reads.grant.mockRejectedValue(new Error('transport'));
    expect((await loadGrantReportSources(scope, reads)).status).toBe('failed');
  });
});

describe('honest pagination receipts', () => {
  it('continues server-clamped short pages using the actual number of returned rows', async () => {
    const reads = port();
    reads.transactions.mockResolvedValueOnce(page([expense('t1')], 3));
    reads.transactions.mockResolvedValueOnce(page([expense('t2')], 3));
    reads.transactions.mockResolvedValueOnce(page([expense('t3')], 3));
    const result = await loadGrantReportSources(scope, reads);
    expect(result.status).toBe('complete');
    expect(reads.transactions.mock.calls).toEqual([
      ['org1', 0],
      ['org1', 1],
      ['org1', 2],
    ]);
    expect(result.reads.transactions).toMatchObject({
      status: 'complete',
      rows: 3,
      count: 3,
      pages: 3,
    });
  });
  it('preserves null and zero values and expenses outside the report period', async () => {
    const reads = port();
    const rows = [
      { ...expense('t1'), amount: null, transaction_date: null },
      { ...expense('t2'), amount: 0, transaction_date: '2025-01-01' },
    ];
    reads.transactions.mockResolvedValue(page(rows));
    const result = await loadGrantReportSources(scope, reads);
    expect(result.data?.transactions).toEqual(rows);
    expect(result.data?.transactionRead).toBe('complete');
  });
  it('keeps missing count evidence partial even when the returned page is empty', async () => {
    const reads = port();
    reads.transactions.mockResolvedValue({ data: [], count: null, error: null });
    const result = await loadGrantReportSources(scope, reads);
    expect(result.status).toBe('partial');
    expect(result.data?.transactionRead).toBe('partial');
    expect(result.reads.transactions?.error?.code).toBe('incomplete');
  });
  it('marks an early empty page partial instead of completing the previous page', async () => {
    const reads = port();
    reads.transactions.mockResolvedValueOnce(page([expense()], 2));
    reads.transactions.mockResolvedValueOnce(page([], 2));
    const result = await loadGrantReportSources(scope, reads);
    expect(result.data?.transactions).toEqual([expense()]);
    expect(result.data?.transactionRead).toBe('partial');
  });
  it('does not hide a changing exact count', async () => {
    const reads = port();
    reads.transactions.mockResolvedValueOnce(page([expense('t1')], 3));
    reads.transactions.mockResolvedValueOnce(page([expense('t2')], 2));
    expect((await loadGrantReportSources(scope, reads)).data?.transactionRead).toBe('partial');
  });
  it.each([false, true])(
    'preserves duplicate identities and marks coverage uncertain, conflict=%s',
    async (conflict) => {
      const reads = port();
      const other = conflict
        ? { ...expense(), grant_id: 'grant2', allocation_id: 'a2' }
        : expense();
      reads.transactions.mockResolvedValueOnce(page([expense()], 2));
      reads.transactions.mockResolvedValueOnce(page([other], 2));
      const result = await loadGrantReportSources(scope, reads);
      expect(result.data?.transactions).toEqual([expense(), other]);
      expect(result.data?.transactionRead).toBe('partial');
      expect(result.error).not.toBeNull();
    },
  );
  it('keeps all supplied allocation identities across grants for B01', async () => {
    const reads = port();
    const rows = ['grant1', 'grant2'].map((grantId) => ({
      id: 'a1',
      nonprofit_id: 'org1',
      grant_id: grantId,
      program_id: 'p1',
      allocated_amount: 100,
      status: 'approved',
      time_window_start: null,
      time_window_end: null,
    }));
    reads.allocations.mockResolvedValue(page(rows, 2));
    const result = await loadGrantReportSources(scope, reads);
    expect(result.data?.allocations).toEqual(rows);
    expect(result.data?.allocationRead).toBe('partial');
  });
  it('distinguishes first-page failure from failure after observed rows', async () => {
    const reads = port();
    reads.transactions.mockResolvedValueOnce({ data: null, count: null, error: failure });
    const first = await loadGrantReportSources(scope, reads);
    expect(first.data?.transactionRead).toBe('failed');
    reads.transactions.mockResolvedValueOnce(page([expense()], 2));
    reads.transactions.mockResolvedValueOnce({ data: null, count: null, error: failure });
    const later = await loadGrantReportSources(scope, reads);
    expect(later.data?.transactionRead).toBe('partial');
    expect(later.data?.transactions).toEqual([expense()]);
  });
  it('keeps unaffected sources complete when another reader throws', async () => {
    const reads = port();
    reads.transactions.mockRejectedValue(new Error('network'));
    const result = await loadGrantReportSources(scope, reads);
    expect(result.data?.transactionRead).toBe('failed');
    expect(result.data?.programRead).toBe('complete');
  });
  it('rejects a foreign organization in an adapter page', async () => {
    const reads = port();
    reads.transactions.mockResolvedValue(page([{ ...expense(), nonprofit_id: 'org2' }]));
    const result = await loadGrantReportSources(scope, reads);
    expect(result.data?.transactionRead).toBe('failed');
    expect(result.data?.transactions).toEqual([]);
  });
  it('stops at the documented page budget without claiming completeness', async () => {
    const reads = port();
    reads.transactions.mockImplementation(async (_org, offset) =>
      page([expense('t' + offset)], 100000),
    );
    const result = await loadGrantReportSources(scope, reads);
    expect(reads.transactions).toHaveBeenCalledTimes(REPORT_MAX_PAGES);
    expect(result.data?.transactionRead).toBe('partial');
    expect(result.reads.transactions?.error?.message).toMatch(/limit|budget/i);
  });
  it('rejects invalid scope before calling the adapter', async () => {
    const reads = port();
    expect((await loadGrantReportSources({ ...scope, nonprofitId: '' }, reads)).status).toBe(
      'failed',
    );
    expect(reads.authorize).not.toHaveBeenCalled();
  });
});
