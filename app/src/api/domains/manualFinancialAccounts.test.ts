import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { manualFinancialAccountsApi } from './manualFinancialAccounts';

const mocks = vi.hoisted(() => {
  const terminal = vi.fn();
  const chain = {
    select: vi.fn(),
    eq: vi.fn(),
    is: vi.fn(),
    single: terminal,
    maybeSingle: terminal,
  };
  const table = {
    select: vi.fn(() => chain),
    insert: vi.fn(() => chain),
    update: vi.fn(() => chain),
  };
  return { terminal, chain, table, from: vi.fn(() => table) };
});
vi.mock('../client', () => ({ api: { supabase: { from: mocks.from } } }));
const id = '00000000-0000-4000-8000-000000000001';
const identity = { nonprofitId: 'np-1', accountId: id };
const fields = {
  name: 'Operating cash',
  institutionName: 'Community bank',
  accountType: 'checking' as const,
  balance: 123.45,
  currency: 'USD',
  asOf: '2026-09-09',
};
const input = { ...fields, nonprofitId: 'np-1', requestId: id };
const row = {
  id,
  nonprofit_id: 'np-1',
  name: 'Operating cash',
  institution_name: 'Community bank',
  account_type: 'checking',
  balance: 123.45,
  currency: 'USD',
  plaid_account_id: null,
  is_active: true,
  as_of: '2026-09-09T00:00:00+00:00',
  created_at: '2026-09-09T10:00:00Z',
  updated_at: '2026-09-09T10:00:00Z',
};
const changed = { ...row, balance: 200, updated_at: '2026-09-10T10:00:00Z' };
const update = { ...identity, ...fields, balance: 200, expectedUpdatedAt: row.updated_at };
const missing = { data: null, error: null };
const conflict = { data: null, error: { code: '23505', message: 'duplicate key' } };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.terminal.mockReset();
  for (const method of [mocks.chain.select, mocks.chain.eq, mocks.chain.is])
    method.mockReturnValue(mocks.chain);
  mocks.terminal.mockResolvedValue({ data: row, error: null });
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-09-10T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('manual cash API', () => {
  it('creates only the explicit manual fields and returns the stored revision', async () => {
    const withExtras = { ...input, plaid_account_id: 'managed', nonprofit_id: 'foreign' };
    const result = await manualFinancialAccountsApi.create(withExtras);
    expect(result).toEqual({ data: row, error: null });
    expect(mocks.table.insert).toHaveBeenCalledWith({
      id,
      nonprofit_id: 'np-1',
      name: fields.name,
      institution_name: fields.institutionName,
      account_type: 'checking',
      balance: 123.45,
      currency: 'USD',
      as_of: '2026-09-09T00:00:00.000Z',
      plaid_account_id: null,
      is_active: true,
    });
    expect(mocks.table.insert.mock.calls[0][0]).not.toHaveProperty('updated_at');
    expect(mocks.chain.single).toHaveBeenCalledOnce();
  });
  it('rejects invalid creation before a database call', async () => {
    const result = await manualFinancialAccountsApi.create({ ...input, currency: '' });
    expect(result.error?.message).toMatch(/currency/i);
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it('acknowledges the same create retry by canonical comparison', async () => {
    mocks.terminal
      .mockResolvedValueOnce(conflict)
      .mockResolvedValueOnce({ data: row, error: null });
    expect(await manualFinancialAccountsApi.create(input)).toEqual({ data: row, error: null });
    expect(mocks.table.insert).toHaveBeenCalledOnce();
    expect(mocks.chain.eq).toHaveBeenCalledWith('id', id);
    expect(mocks.chain.eq).toHaveBeenCalledWith('nonprofit_id', 'np-1');
    expect(mocks.chain.is).toHaveBeenCalledWith('plaid_account_id', null);
  });
  it.each([
    { ...row, balance: 99 },
    { ...row, currency: 'CAD' },
    { ...row, is_active: false },
    { ...row, as_of: '2026-09-08T00:00:00Z' },
  ])('refuses a changed create retry', async (existing) => {
    mocks.terminal
      .mockResolvedValueOnce(conflict)
      .mockResolvedValueOnce({ data: existing, error: null });
    const result = await manualFinancialAccountsApi.create(input);
    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/already|changed|review/i);
  });
  it.each([
    { ...row, nonprofit_id: 'foreign' },
    { ...row, id: '00000000-0000-4000-8000-000000000099' },
    { ...row, plaid_account_id: 'linked' },
    { ...row, currency: null },
    { ...row, balance: '' },
    { ...row, balance: ' ' },
    { ...row, created_at: 'not a date' },
    { ...row, as_of: 'not a date' },
    null,
  ])('refuses an unverified create/read response', async (data) => {
    mocks.terminal.mockResolvedValue({ data, error: null });
    const result = await manualFinancialAccountsApi.get(identity);
    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(Error);
  });
  it('propagates an unavailable read without manufacturing a balance', async () => {
    mocks.terminal.mockResolvedValue({ data: null, error: { message: 'network unavailable' } });
    expect((await manualFinancialAccountsApi.get(identity)).error?.message).toMatch(
      /network unavailable/,
    );
  });
  it('updates with tenant, manual-source, active and revision predicates', async () => {
    mocks.terminal.mockResolvedValue({ data: changed, error: null });
    expect(await manualFinancialAccountsApi.update(update)).toEqual({ data: changed, error: null });
    expect(mocks.chain.eq).toHaveBeenCalledWith('nonprofit_id', 'np-1');
    expect(mocks.chain.eq).toHaveBeenCalledWith('id', id);
    expect(mocks.chain.eq).toHaveBeenCalledWith('updated_at', row.updated_at);
    expect(mocks.chain.eq).toHaveBeenCalledWith('is_active', true);
    expect(mocks.chain.is).toHaveBeenCalledWith('plaid_account_id', null);
    expect(mocks.table.update.mock.calls[0][0]).not.toHaveProperty('updated_at');
    expect(mocks.table.update.mock.calls[0][0]).not.toHaveProperty('plaid_account_id');
  });
  it('recognizes a retried completed update with the new canonical revision', async () => {
    mocks.terminal
      .mockResolvedValueOnce(missing)
      .mockResolvedValueOnce({ data: changed, error: null });
    expect(await manualFinancialAccountsApi.update(update)).toEqual({ data: changed, error: null });
  });
  it('refuses a stale update when the stored state differs', async () => {
    mocks.terminal.mockResolvedValueOnce(missing).mockResolvedValueOnce({ data: row, error: null });
    const result = await manualFinancialAccountsApi.update(update);
    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/changed|refresh/i);
  });
  it('does not attempt a write without the expected server revision', async () => {
    const result = await manualFinancialAccountsApi.update({ ...update, expectedUpdatedAt: '' });
    expect(result.error?.message).toMatch(/revision/i);
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it('archives a manual record with its revision and retains its data', async () => {
    const archived = { ...changed, is_active: false };
    mocks.terminal.mockResolvedValue({ data: archived, error: null });
    expect(
      await manualFinancialAccountsApi.archive({ ...identity, expectedUpdatedAt: row.updated_at }),
    ).toEqual({ data: archived, error: null });
    expect(mocks.table.update).toHaveBeenCalledWith({ is_active: false });
    expect(mocks.chain.is).toHaveBeenCalledWith('plaid_account_id', null);
    expect(mocks.chain.eq).toHaveBeenCalledWith('updated_at', row.updated_at);
  });
  it('keeps archive retries idempotent', async () => {
    const archived = { ...changed, is_active: false };
    mocks.terminal
      .mockResolvedValueOnce(missing)
      .mockResolvedValueOnce({ data: archived, error: null });
    expect(
      (await manualFinancialAccountsApi.archive({ ...identity, expectedUpdatedAt: row.updated_at }))
        .data,
    ).toEqual(archived);
  });
  it('keeps a provider-managed account unavailable to updates', async () => {
    mocks.terminal
      .mockResolvedValueOnce(missing)
      .mockResolvedValueOnce({ data: { ...row, plaid_account_id: 'linked' }, error: null });
    expect((await manualFinancialAccountsApi.update(update)).error).toBeInstanceOf(Error);
  });
  it('returns thrown transport failures as actionable errors', async () => {
    mocks.terminal.mockRejectedValue(new Error('connection interrupted'));
    const result = await manualFinancialAccountsApi.create(input);
    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/connection interrupted/);
  });
});
