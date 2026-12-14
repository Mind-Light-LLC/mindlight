/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

/**
 * Pure canonical Finance projections, idempotent row builders, and sync error
 * classification for `SpecDrivenAdapter`. No `any`. No em dashes.
 */
import { money, sourceRecord, str } from './mappers/canonical.ts';
import {
  proposeClassification,
  type FunctionType,
  type FundType,
} from './mappers/accountClassifier.ts';
import type { RowContext } from './mappers/rows.ts';

export interface CanonicalFinancialAccount {
  external_id: string;
  name: string;
  number?: string;
  account_type?: string;
  restriction?: string;
  fund?: string;
  parent_account_id?: string;
  is_active: boolean;
  balance?: number;
  currency?: string;
  source_updated_at?: string;
  source_record?: Record<string, unknown>;
}

export interface CanonicalFinancialTransaction {
  external_id: string;
  posted_at: string;
  amount: number;
  account_id?: string;
  account_name?: string;
  entry_type?: string;
  functional_class?: string;
  fund?: string;
  program_name?: string;
  counterparty_name?: string;
  organization_id?: string;
  memo?: string;
  reference?: string;
  reconciled?: boolean;
  currency?: string;
  source_updated_at?: string;
  source_record?: Record<string, unknown>;
}

export interface DerivedAccountClass {
  functionType: FunctionType | null;
  fundType: FundType;
  accountName: string;
}

const ISO_CURRENCY_RE = /^[A-Z]{3}$/;
const normCurrency = (v?: string): string => {
  const u = (v ?? '').trim().toUpperCase();
  return ISO_CURRENCY_RE.test(u) ? u : 'USD';
};
const normDateOnly = (v: string | undefined, fb: string): string => {
  const r = (v ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(r)) return r.slice(0, 10);
  const p = r ? Date.parse(r) : Number.NaN;
  return !Number.isNaN(p) ? new Date(p).toISOString().slice(0, 10) : fb.slice(0, 10);
};
const normFund = (v: string | undefined, fb: FundType): FundType => {
  const l = (v ?? '').trim().toLowerCase();
  return l.includes('unrestricted') ? 'unrestricted' : l.includes('restricted') ? 'restricted' : fb;
};
const normFn = (v: string | undefined, fb: FunctionType | null): FunctionType | null => {
  const l = (v ?? '').trim().toLowerCase();
  if (l === 'program' || l === 'fundraising') return l;
  return l === 'management' || l === 'management_general' || l === 'admin' ? 'management' : fb;
};
const parseBool = (v: unknown, def: boolean): boolean => {
  if (typeof v === 'boolean') return v;
  if (typeof v !== 'string') return def;
  const l = v.trim().toLowerCase();
  if (['false', '0', 'inactive', 'closed', 'disabled'].includes(l)) return false;
  return ['true', '1', 'active', 'open', 'enabled'].includes(l) ? true : def;
};

export const toFinancialAccount = (
  mapped: Record<string, unknown>,
  raw: unknown,
): CanonicalFinancialAccount => ({
  external_id: str(mapped.external_id) ?? String(mapped.external_id ?? '').trim(),
  name: str(mapped.name) ?? 'Account',
  number: str(mapped.number),
  account_type: str(mapped.account_type),
  restriction: str(mapped.restriction),
  fund: str(mapped.fund),
  parent_account_id: str(mapped.parent_account_id),
  is_active: parseBool(mapped.is_active, true),
  balance: mapped.balance === undefined ? undefined : money(mapped.balance),
  currency: str(mapped.currency),
  source_updated_at: str(mapped.source_updated_at),
  source_record: sourceRecord(raw),
});

export const toFinancialTransaction = (
  mapped: Record<string, unknown>,
  raw: unknown,
): CanonicalFinancialTransaction => ({
  external_id: str(mapped.external_id) ?? String(mapped.external_id ?? '').trim(),
  posted_at: str(mapped.posted_at) ?? str(mapped.source_updated_at) ?? '',
  amount: money(mapped.amount),
  account_id: str(mapped.account_id),
  account_name: str(mapped.account_name),
  entry_type: str(mapped.entry_type),
  functional_class: str(mapped.functional_class),
  fund: str(mapped.fund),
  program_name: str(mapped.program_name),
  counterparty_name: str(mapped.counterparty_name),
  organization_id: str(mapped.organization_id),
  memo: str(mapped.memo),
  reference: str(mapped.reference),
  reconciled: mapped.reconciled === undefined ? undefined : parseBool(mapped.reconciled, false),
  currency: str(mapped.currency),
  source_updated_at: str(mapped.source_updated_at),
  source_record: sourceRecord(raw),
});

export function buildChartOfAccountRows(
  accounts: readonly CanonicalFinancialAccount[],
  ctx: RowContext,
  source: string,
): { rows: Array<Record<string, unknown>>; classMap: Map<string, DerivedAccountClass> } {
  const dedup = new Map<string, CanonicalFinancialAccount>();
  for (const a of accounts) if (a.external_id) dedup.set(a.external_id, a);
  const classMap = new Map<string, DerivedAccountClass>();
  const rows: Array<Record<string, unknown>> = [];
  for (const acct of dedup.values()) {
    const p = proposeClassification({ Name: acct.name, AccountType: acct.account_type ?? null });
    const fundType = normFund(acct.restriction ?? acct.fund, p.fundType);
    classMap.set(acct.external_id, {
      functionType: p.functionType,
      fundType,
      accountName: acct.name,
    });
    rows.push({
      nonprofit_id: ctx.nonprofitId,
      tenant_id: ctx.nonprofitId,
      connector_id: ctx.connectorId,
      source,
      source_system: source,
      source_record_id: acct.external_id,
      external_id: acct.external_id,
      name: acct.name,
      account_number: acct.number ?? null,
      account_type: acct.account_type ?? null,
      classification: acct.account_type ?? null,
      function_type: p.functionType,
      fund_type: fundType,
      classification_source: p.source,
      classification_rationale: p.rationale,
      is_active: acct.is_active,
      raw_data: {
        ...(acct.source_record ?? {}),
        canonical_balance: acct.balance ?? null,
        canonical_currency: normCurrency(acct.currency),
      },
      last_sync_run_id: ctx.runId,
    });
  }
  return { rows, classMap };
}

export function buildFinancialTransactionRows(
  transactions: readonly CanonicalFinancialTransaction[],
  ctx: RowContext,
  source: string,
  classMap: ReadonlyMap<string, DerivedAccountClass>,
): Array<Record<string, unknown>> {
  const dedup = new Map<string, CanonicalFinancialTransaction>();
  for (const t of transactions) if (t.external_id) dedup.set(t.external_id, t);
  const rows: Array<Record<string, unknown>> = [];
  for (const tx of dedup.values()) {
    const cls = tx.account_id ? classMap.get(tx.account_id) : undefined;
    const isIncome = ['deposit', 'income', 'invoice', 'credit'].includes(
      (tx.entry_type ?? '').trim().toLowerCase(),
    );
    rows.push({
      nonprofit_id: ctx.nonprofitId,
      connector_id: ctx.connectorId,
      source,
      external_id: tx.external_id,
      external_type: tx.entry_type ?? 'transaction',
      transaction_type: isIncome ? 'income' : 'expense',
      transaction_date: normDateOnly(tx.posted_at, ctx.now),
      amount: isIncome ? Math.abs(tx.amount) : -Math.abs(tx.amount),
      currency: normCurrency(tx.currency),
      description:
        tx.memo ??
        (tx.counterparty_name
          ? `Card or ledger entry: ${tx.counterparty_name}`
          : `${source} entry`),
      category: tx.entry_type ?? 'Card & Ledger',
      account_name: tx.account_name ?? cls?.accountName ?? source,
      account_id: tx.account_id ?? null,
      vendor_name: tx.counterparty_name ?? null,
      function_type: isIncome ? null : normFn(tx.functional_class, cls?.functionType ?? null),
      fund_type: normFund(tx.fund, cls?.fundType ?? 'unrestricted'),
      program_area: tx.program_name ?? null,
      memo: tx.memo ?? null,
      status: 'synced',
      source_updated_at: tx.source_updated_at ?? ctx.now,
      raw_data: tx.source_record ?? {},
      last_sync_run_id: ctx.runId,
    });
  }
  return rows;
}

export type ConnectorSyncErrorKind = 'transient' | 'auth_rejected' | 'permanent';

const TRANSIENT_ERROR_RE =
  /connector request failed:\s*(?:408|425|429|500|502|503|504)\b|network timeout|timed?\s*out|econnreset|etimedout|enotfound|fetch failed|abort|rate limit/i;
const AUTH_REJECTED_RE =
  /connector(?:\s+'[^']+')?\s+request failed:\s*(?:401|403)\b|\b(?:401|403)\b.*(?:unauthorized|forbidden|revoked|expired|re-authoriz)|access token has expired|refresh returned no access token|stored credentials carry no|credentials not found|item_login_required|invalid_grant|invalid api key/i;

export function classifyConnectorSyncError(error: unknown): ConnectorSyncErrorKind {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  if (!msg.trim()) return 'permanent';
  if (TRANSIENT_ERROR_RE.test(msg)) return 'transient';
  return AUTH_REJECTED_RE.test(msg) ? 'auth_rejected' : 'permanent';
}

export function isConnectorReauthRequired(
  status: string | null | undefined,
  errorMessage: string | null | undefined,
): boolean {
  const s = (status ?? '').trim().toLowerCase();
  if (s === 'connected' || s === 'degraded' || s === 'syncing') return false;
  return classifyConnectorSyncError(errorMessage ?? '') === 'auth_rejected';
}
