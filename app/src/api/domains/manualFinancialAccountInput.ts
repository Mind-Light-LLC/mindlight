import type {
  ManualFinancialAccountInput,
  ManualFinancialAccountValues,
} from './manualFinancialAccountTypes';
import { orgLocalDate, utcDateOnly } from '@lib/orgLocalDate';

export function validateManualAccountIdentity(
  nonprofitId: string,
  id: string,
  revision?: string,
): void {
  if (typeof nonprofitId !== 'string' || !nonprofitId.trim())
    throw new Error('An organization is required.');
  if (
    typeof id !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    throw new Error('A valid account request identifier is required.');
  }
  if (
    revision !== undefined &&
    (typeof revision !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T/.test(revision) ||
      !Number.isFinite(Date.parse(revision)))
  )
    throw new Error('Refresh the account to obtain its current revision.');
}

export function normalizeManualAccountInput(
  input: ManualFinancialAccountInput,
): ManualFinancialAccountValues {
  if (typeof input.name !== 'string' || !input.name.trim())
    throw new Error('Enter an account name.');
  if (typeof input.currency !== 'string' || !/^[A-Za-z]{3}$/.test(input.currency.trim())) {
    throw new Error('Enter an explicit three-letter currency code.');
  }
  if (!['checking', 'savings', 'cash'].includes(input.accountType))
    throw new Error('Choose a cash account type.');
  if (typeof input.balance !== 'number' || !Number.isFinite(input.balance))
    throw new Error('Enter a valid balance.');
  if (Math.abs(input.balance) > 999999999999.99)
    throw new Error('The balance is outside the supported range.');
  if (Number(input.balance.toFixed(2)) !== input.balance)
    throw new Error('Enter the balance in whole cents.');
  if (input.institutionName != null && typeof input.institutionName !== 'string')
    throw new Error('Enter an institution name or leave it blank.');
  if (typeof input.asOf !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.asOf))
    throw new Error('Enter the balance date.');
  const date = new Date(`${input.asOf}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || utcDateOnly(date) !== input.asOf)
    throw new Error('Enter a valid balance date.');
  if (input.asOf > orgLocalDate()) throw new Error('A recorded balance cannot have a future date.');
  return {
    name: input.name.trim(),
    institution_name: input.institutionName?.trim() || null,
    account_type: input.accountType,
    balance: input.balance,
    currency: input.currency.trim().toUpperCase(),
    as_of: date.toISOString(),
  };
}
