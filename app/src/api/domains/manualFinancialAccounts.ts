import { api, type ApiResponse } from '../client';
import {
  normalizeManualAccountInput,
  validateManualAccountIdentity,
} from './manualFinancialAccountInput';
import type {
  ArchiveManualFinancialAccountInput,
  CreateManualFinancialAccountInput,
  ManualFinancialAccount,
  ManualFinancialAccountIdentity,
  ManualFinancialAccountValues,
  UpdateManualFinancialAccountInput,
} from './manualFinancialAccountTypes';

type DatabaseResult = { data: unknown; error: { message: string; code?: string } | null };
interface Query {
  select(columns: string): Query;
  eq(column: string, value: string | boolean): Query;
  is(column: string, value: null): Query;
  single(): PromiseLike<DatabaseResult>;
  maybeSingle(): PromiseLike<DatabaseResult>;
}
interface Table {
  select(columns: string): Query;
  insert(values: Record<string, unknown>): Query;
  update(values: Record<string, unknown>): Query;
}
interface CashClient {
  from(table: string): Table;
}
const table = () => (api.supabase as unknown as CashClient).from('financial_accounts');
// Named columns so a dropped column fails here, at the read, not at render time (QH-02).
const ACCOUNT_COLUMNS =
  'id, nonprofit_id, name, institution_name, account_type, balance, currency, plaid_account_id, is_active, as_of, created_at, updated_at';
const unavailable = () =>
  new Error('The manual cash account is unavailable. Refresh the account list.');
const nullableString = (value: unknown): value is string | null =>
  value === null || typeof value === 'string';

function accountFrom(
  result: DatabaseResult,
  identity: ManualFinancialAccountIdentity,
): ManualFinancialAccount {
  if (result.error) throw new Error(result.error.message || 'The cash account could not be read.');
  if (!result.data || typeof result.data !== 'object' || Array.isArray(result.data))
    throw unavailable();
  const row = result.data as Record<string, unknown>;
  const balance =
    typeof row.balance === 'number' ||
    (typeof row.balance === 'string' && row.balance.trim() !== '')
      ? Number(row.balance)
      : Number.NaN;
  if (
    typeof row.id !== 'string' ||
    typeof row.name !== 'string' ||
    typeof row.currency !== 'string' ||
    typeof row.created_at !== 'string' ||
    typeof row.updated_at !== 'string' ||
    !nullableString(row.institution_name) ||
    !nullableString(row.account_type) ||
    !nullableString(row.as_of) ||
    row.id.toLowerCase() !== identity.accountId.toLowerCase() ||
    row.nonprofit_id !== identity.nonprofitId ||
    row.plaid_account_id !== null ||
    typeof row.is_active !== 'boolean' ||
    !Number.isFinite(balance) ||
    !Number.isFinite(Date.parse(row.created_at)) ||
    !Number.isFinite(Date.parse(row.updated_at)) ||
    (row.as_of !== null && !Number.isFinite(Date.parse(row.as_of)))
  )
    throw unavailable();
  return {
    id: row.id,
    nonprofit_id: row.nonprofit_id,
    name: row.name,
    institution_name: row.institution_name,
    account_type: row.account_type,
    balance,
    currency: row.currency,
    plaid_account_id: null,
    is_active: row.is_active,
    as_of: row.as_of,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function scoped(query: Query, identity: ManualFinancialAccountIdentity): Query {
  return query
    .eq('nonprofit_id', identity.nonprofitId)
    .eq('id', identity.accountId)
    .is('plaid_account_id', null);
}

async function read(identity: ManualFinancialAccountIdentity): Promise<ManualFinancialAccount> {
  return accountFrom(
    await scoped(table().select(ACCOUNT_COLUMNS), identity).maybeSingle(),
    identity,
  );
}

function matchesValues(row: ManualFinancialAccount, values: ManualFinancialAccountValues): boolean {
  return (
    row.is_active &&
    row.name === values.name &&
    row.institution_name === values.institution_name &&
    row.account_type === values.account_type &&
    row.currency === values.currency &&
    row.balance === values.balance &&
    Date.parse(row.as_of ?? '') === Date.parse(values.as_of)
  );
}

async function perform(
  operation: () => Promise<ManualFinancialAccount>,
): Promise<ApiResponse<ManualFinancialAccount>> {
  try {
    return { data: await operation(), error: null };
  } catch (error) {
    return {
      data: null,
      error:
        error instanceof Error
          ? error
          : new Error('The cash account could not be saved. Please retry.'),
    };
  }
}

async function mutate(
  identity: ArchiveManualFinancialAccountInput,
  values: Record<string, unknown>,
  matches: (row: ManualFinancialAccount) => boolean,
): Promise<ManualFinancialAccount> {
  validateManualAccountIdentity(
    identity.nonprofitId,
    identity.accountId,
    identity.expectedUpdatedAt ?? '',
  );
  const result = await scoped(table().update(values), identity)
    .eq('is_active', true)
    .eq('updated_at', identity.expectedUpdatedAt)
    .select(ACCOUNT_COLUMNS)
    .maybeSingle();
  if (result.error) throw new Error(result.error.message || 'The cash account could not be saved.');
  const account = result.data ? accountFrom(result, identity) : await read(identity);
  if (!matches(account))
    throw new Error('The account changed. Refresh the account list before saving again.');
  return account;
}

export const manualFinancialAccountsApi = {
  get: (identity: ManualFinancialAccountIdentity): Promise<ApiResponse<ManualFinancialAccount>> =>
    perform(async () => {
      validateManualAccountIdentity(identity.nonprofitId, identity.accountId);
      return read(identity);
    }),

  create: (
    input: CreateManualFinancialAccountInput,
  ): Promise<ApiResponse<ManualFinancialAccount>> =>
    perform(async () => {
      validateManualAccountIdentity(input.nonprofitId, input.requestId);
      const values = normalizeManualAccountInput(input);
      const identity = { nonprofitId: input.nonprofitId, accountId: input.requestId };
      const result = await table()
        .insert({
          ...values,
          id: input.requestId,
          nonprofit_id: input.nonprofitId,
          plaid_account_id: null,
          is_active: true,
        })
        .select(ACCOUNT_COLUMNS)
        .single();
      if (result.error?.code === '23505') {
        const existing = await read(identity);
        if (!matchesValues(existing, values))
          throw new Error(
            'This request identifier already has a different account balance. Review the existing record.',
          );
        return existing;
      }
      const account = accountFrom(result, identity);
      if (!matchesValues(account, values))
        throw new Error('The saved balance could not be confirmed. Refresh the account list.');
      return account;
    }),

  update: (
    input: UpdateManualFinancialAccountInput,
  ): Promise<ApiResponse<ManualFinancialAccount>> =>
    perform(async () => {
      const values = normalizeManualAccountInput(input);
      return mutate(input, { ...values }, (row) => matchesValues(row, values));
    }),

  archive: (
    input: ArchiveManualFinancialAccountInput,
  ): Promise<ApiResponse<ManualFinancialAccount>> =>
    perform(() => mutate(input, { is_active: false }, (row) => !row.is_active)),
};
