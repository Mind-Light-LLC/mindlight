import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fiscalPeriodsApi } from './fiscalPeriods';

const transport = vi.hoisted(() => ({ list: vi.fn(), rpc: vi.fn() }));
vi.mock('@api/client', () => ({ default: transport }));
const period = {
  id: 'period-a',
  nonprofit_id: 'org-a',
  period_start: '2026-01-01',
  period_end: '2026-12-31',
  fiscal_year: 2026,
  status: 'draft',
  source: 'quickbooks',
  closed_at: null,
  closed_by: null,
  reopened_at: null,
  reopened_by: null,
  reopened_reason: null,
};
beforeEach(() => vi.resetAllMocks());

describe('scoped reporting period API', () => {
  it('reads active periods in the requested organization', async () => {
    transport.list.mockResolvedValue({ data: [period], error: null, hasMore: false });
    expect((await fiscalPeriodsApi.list('org-a')).data).toEqual([period]);
    expect(transport.list).toHaveBeenCalledWith(
      'fiscal_periods',
      {
        nonprofit_id: 'org-a',
        deleted_at: { is: null },
      },
      expect.objectContaining({ orderBy: 'period_end', ascending: false }),
    );
  });

  it.each([
    { data: [period], error: null, hasMore: true },
    { data: [{ ...period, nonprofit_id: 'org-b' }], error: null, hasMore: false },
    { data: [{ ...period, status: 'unknown' }], error: null, hasMore: false },
    { data: null, error: null, hasMore: false },
  ])('withholds incomplete or invalid period responses', async (response) => {
    transport.list.mockResolvedValue(response);
    const result = await fiscalPeriodsApi.list('org-a');
    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(Error);
  });

  it('does not turn a thrown read failure into an empty workspace', async () => {
    transport.list.mockRejectedValue(new Error('Connection lost'));
    expect((await fiscalPeriodsApi.list('org-a')).error?.message).toContain('Connection lost');
  });

  it('scopes trial balance reads and refuses partial figures', async () => {
    transport.list.mockResolvedValue({ data: [], error: null, hasMore: true });
    expect((await fiscalPeriodsApi.listTrialBalance('org-a', 'period-a')).data).toBeNull();
    expect(transport.list).toHaveBeenCalledWith(
      'trial_balance_lines',
      {
        nonprofit_id: 'org-a',
        period_id: 'period-a',
        deleted_at: { is: null },
      },
      expect.objectContaining({ select: expect.stringContaining('chart_of_accounts') }),
    );
  });

  it('refuses a trial balance classification from another organization', async () => {
    transport.list.mockResolvedValue({
      data: [
        {
          nonprofit_id: 'org-a',
          period_id: 'period-a',
          account_external_id: 'cash',
          account_name: 'Cash',
          debit: 100,
          credit: 0,
          chart_of_accounts: { nonprofit_id: 'org-b', account_type: 'asset', deleted_at: null },
        },
      ],
      error: null,
      hasMore: false,
    });
    expect((await fiscalPeriodsApi.listTrialBalance('org-a', 'period-a')).data).toBeNull();
  });

  it.each([null, '', false, 100000000000000])(
    'withholds malformed amounts instead of coercing them to zero',
    async (debit) => {
      transport.list.mockResolvedValue({
        data: [
          {
            nonprofit_id: 'org-a',
            period_id: 'period-a',
            account_external_id: 'cash',
            account_name: 'Cash',
            debit,
            credit: 0,
          },
        ],
        error: null,
        hasMore: false,
      });
      const result = await fiscalPeriodsApi.listTrialBalance('org-a', 'period-a');
      expect(result.data).toBeNull();
      expect(result.error).toBeInstanceOf(Error);
    },
  );

  it.each([null, { ...period, id: 'other' }, { ...period, nonprofit_id: 'org-b' }, period])(
    'does not acknowledge the wrong period, organization or status',
    async (data) => {
      transport.rpc.mockResolvedValue({ data, error: null });
      expect(
        (await fiscalPeriodsApi.changeStatus('org-a', 'period-a', 'close')).error,
      ).toBeInstanceOf(Error);
    },
  );

  it('requires a reopen reason and passes no fabricated actor or clock', async () => {
    expect(
      (await fiscalPeriodsApi.changeStatus('org-a', 'period-a', 'reopen', ' ')).error,
    ).toBeInstanceOf(Error);
    expect(transport.rpc).not.toHaveBeenCalled();
    transport.rpc.mockResolvedValue({
      data: { ...period, reopened_reason: 'Correct allocation' },
      error: null,
    });
    expect(
      (await fiscalPeriodsApi.changeStatus('org-a', 'period-a', 'reopen', ' Correct allocation '))
        .error,
    ).toBeNull();
    expect(transport.rpc).toHaveBeenCalledWith('reopen_fiscal_period', {
      p_period_id: 'period-a',
      p_reason: 'Correct allocation',
    });
  });

  it('accepts the returned locked row without inventing a lock timestamp', async () => {
    transport.rpc.mockResolvedValue({ data: { ...period, status: 'locked' }, error: null });
    expect((await fiscalPeriodsApi.changeStatus('org-a', 'period-a', 'lock')).data?.status).toBe(
      'locked',
    );
    expect(transport.rpc).toHaveBeenCalledWith('lock_fiscal_period', { p_period_id: 'period-a' });
  });
});
