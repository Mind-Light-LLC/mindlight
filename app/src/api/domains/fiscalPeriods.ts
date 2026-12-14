import api from '@api/client';
import type { ApiResponse } from '../apiClientTypes';
import { looksLikeRawLeak } from '../client/invokeHelpers';

export type FiscalPeriod = {
  id: string;
  nonprofit_id: string;
  period_start: string;
  period_end: string;
  fiscal_year: number | null;
  status: 'draft' | 'closed' | 'locked';
  source: string;
  closed_at: string | null;
  closed_by: string | null;
  reopened_at: string | null;
  reopened_by: string | null;
  reopened_reason: string | null;
};
type ReportingPeriodAction = 'close' | 'reopen' | 'lock';
export type FinancialTrialBalanceLine = {
  account_external_id: string;
  account_name: string | null;
  debit: number;
  credit: number;
  account_type: string | null;
};

function row(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('The server returned an invalid financial record. Reload to verify it.');
  }
  return value as Record<string, unknown>;
}
function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim())
    throw new Error('A financial record is incomplete.');
  return value;
}
function amount(value: unknown): number {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^-?\d+(\.\d+)?$/.test(value))) {
    throw new Error('The trial balance contains an invalid amount.');
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || Math.abs(parsed) > Number.MAX_SAFE_INTEGER / 100)
    throw new Error('The trial balance contains an invalid or unsupported amount.');
  return parsed;
}
const optionalText = (value: unknown): string | null => (value == null ? null : text(value));
function period(value: unknown, nonprofitId: string): FiscalPeriod {
  const r = row(value);
  if (r.nonprofit_id !== nonprofitId || !['draft', 'closed', 'locked'].includes(String(r.status))) {
    throw new Error(
      'The returned period does not match this organization or has an unknown state.',
    );
  }
  const start = text(r.period_start),
    end = text(r.period_end);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) {
    throw new Error('The reporting period dates are invalid.');
  }
  if (r.fiscal_year != null && !Number.isInteger(r.fiscal_year))
    throw new Error('The fiscal year is invalid.');
  return {
    id: text(r.id),
    nonprofit_id: nonprofitId,
    period_start: start,
    period_end: end,
    fiscal_year: r.fiscal_year == null ? null : Number(r.fiscal_year),
    status: r.status as FiscalPeriod['status'],
    source: text(r.source),
    closed_at: optionalText(r.closed_at),
    closed_by: optionalText(r.closed_by),
    reopened_at: optionalText(r.reopened_at),
    reopened_by: optionalText(r.reopened_by),
    reopened_reason: optionalText(r.reopened_reason),
  };
}
function safeError(value: unknown): Error {
  const message =
    value instanceof Error
      ? value.message
      : value && typeof value === 'object' && 'message' in value
        ? String(value.message)
        : '';
  return new Error(
    message && !looksLikeRawLeak(message)
      ? message
      : 'The financial request failed. Retry to verify its state.',
  );
}
async function result<T>(work: () => Promise<T>): Promise<ApiResponse<T>> {
  try {
    return { data: await work(), error: null };
  } catch (error) {
    return { data: null, error: safeError(error) };
  }
}
function completeRows(data: unknown, hasMore: boolean): unknown[] {
  if (hasMore !== false || !Array.isArray(data)) {
    throw new Error(
      'The financial read is incomplete. Figures are withheld until all records can be loaded.',
    );
  }
  return data;
}

export const fiscalPeriodsApi = {
  list: (nonprofitId: string) =>
    result(async () => {
      const { data, error, hasMore } = await api.list(
        'fiscal_periods',
        {
          nonprofit_id: text(nonprofitId),
          deleted_at: { is: null },
        },
        { orderBy: 'period_end', ascending: false, limit: 1000 },
      );
      if (error) throw error;
      return completeRows(data, hasMore).map((value) => period(value, nonprofitId));
    }),

  listTrialBalance: (nonprofitId: string, periodId: string) =>
    result(async (): Promise<FinancialTrialBalanceLine[]> => {
      const { data, error, hasMore } = await api.list(
        'trial_balance_lines',
        {
          nonprofit_id: text(nonprofitId),
          period_id: text(periodId),
          deleted_at: { is: null },
        },
        {
          select: '*, chart_of_accounts(nonprofit_id, account_type, deleted_at)',
          orderBy: 'account_external_id',
          ascending: true,
          limit: 1000,
        },
      );
      if (error) throw error;
      return completeRows(data, hasMore).map((value) => {
        const r = row(value),
          debit = amount(r.debit),
          credit = amount(r.credit);
        const account = r.chart_of_accounts == null ? null : row(r.chart_of_accounts);
        if (
          r.nonprofit_id !== nonprofitId ||
          r.period_id !== periodId ||
          (account !== null &&
            (account.nonprofit_id !== nonprofitId || account.deleted_at != null)) ||
          r.debit == null ||
          r.credit == null ||
          !Number.isFinite(debit) ||
          !Number.isFinite(credit)
        )
          throw new Error('The trial balance contains an invalid or unrelated record.');
        return {
          account_external_id: text(r.account_external_id),
          account_name: optionalText(r.account_name),
          debit,
          credit,
          account_type: account === null ? null : optionalText(account.account_type),
        };
      });
    }),

  changeStatus: (
    nonprofitId: string,
    periodId: string,
    action: ReportingPeriodAction,
    reason?: string,
  ) =>
    result(async () => {
      const expected = { close: 'closed', reopen: 'draft', lock: 'locked' } as const;
      if (action === 'reopen' && !reason?.trim())
        throw new Error('Give a reason for reopening this period.');
      const rpc = {
        close: 'close_fiscal_period',
        reopen: 'reopen_fiscal_period',
        lock: 'lock_fiscal_period',
      } as const;
      const { data, error } = await api.rpc(rpc[action], {
        p_period_id: text(periodId),
        ...(action === 'reopen' ? { p_reason: reason?.trim() } : {}),
      });
      if (error) throw error;
      const saved = period(data, nonprofitId);
      if (saved.id !== periodId || saved.status !== expected[action]) {
        throw new Error(
          'The server did not confirm this period change. Reload before trying again.',
        );
      }
      return saved;
    }),
};
