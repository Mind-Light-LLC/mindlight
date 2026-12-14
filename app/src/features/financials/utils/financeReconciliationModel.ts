import { utcDateOnly } from '@lib/orgLocalDate';
import {
  FINANCE_AMOUNT_CONTRACTS,
  type FinanceCurrencyEvidence,
  type FinanceCurrencyScale,
  type FinanceMoneySource,
  type FinanceMoneyValue,
} from './financeMoneyContract';
import {
  financeCurrencyCode,
  financeCurrencyScale,
  hasFinanceCurrencyEvidence,
} from './financeMoneyModel';

export interface FinancePeriod {
  start: string;
  end: string;
}
export interface FinanceSourceRead {
  id: string;
  nonprofitId: string;
  sourceField: FinanceMoneySource;
  status: 'complete' | 'partial' | 'unavailable' | 'not_connected';
  sourcePresent: boolean;
  authorized: boolean;
  rowCount: number | null;
  currency: unknown;
  currencyEvidence: FinanceCurrencyEvidence;
  period: FinancePeriod | null;
  dateField: string | null;
  asOf: string | null;
  sourceRunId: string | null;
}
export interface FinanceAccountingBasis {
  kind: 'cash' | 'accrual' | 'position' | 'commitment' | 'allocation' | 'recorded' | 'unknown';
  reference: string | null;
  reconciliation: 'reconciled' | 'unreconciled' | 'unknown' | 'not_applicable';
  sourceReadIds: readonly string[];
  period: FinancePeriod | null;
  overlap: 'verified_disjoint' | 'unknown';
}
export type FinanceReconciliationIssue =
  | 'basis_unknown'
  | 'basis_unreconciled'
  | 'missing_source'
  | 'duplicate_source'
  | 'source_incomplete'
  | 'source_absent'
  | 'unauthorized_source'
  | 'row_count_mismatch'
  | 'currency_unknown'
  | 'currency_mismatch'
  | 'currency_evidence_missing'
  | 'tenant_mismatch'
  | 'source_mismatch'
  | 'date_provenance_missing'
  | 'period_mismatch'
  | 'source_overlap_unknown'
  | 'duplicate_record'
  | 'incompatible_sources'
  | 'money_withheld'
  | 'unsafe_total';
export interface FinanceReconciliationInput {
  nonprofitId: string;
  currency: unknown;
  records: readonly FinanceMoneyValue[];
  sourceReads: readonly FinanceSourceRead[];
  basis: FinanceAccountingBasis;
}
export interface FinanceReconciliationResult {
  status: 'known' | 'empty' | 'withheld';
  amountMinor: number | null;
  currency: string | null;
  currencyScale: FinanceCurrencyScale | null;
  sourcePresent: boolean;
  asOf: string | null;
  basisKind: FinanceAccountingBasis['kind'];
  basisReference: string | null;
  reconciliation: FinanceAccountingBasis['reconciliation'];
  includedRecordIds: string[];
  includedSourceReadIds: string[];
  excludedSourceReadIds: string[];
  issues: FinanceReconciliationIssue[];
}

function day(value: string | null): string | null {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)
  )
    return null;
  const date = value.slice(0, 10);
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(Date.parse(value)) &&
    Number.isFinite(parsed.valueOf()) &&
    utcDateOnly(parsed) === date
    ? date
    : null;
}

function validPeriod(period: FinancePeriod | null): period is FinancePeriod {
  return (
    !!period &&
    day(period.start) === period.start &&
    day(period.end) === period.end &&
    period.start <= period.end
  );
}

function samePeriod(left: FinancePeriod | null, right: FinancePeriod | null): boolean {
  return (
    (left === null && right === null) ||
    (validPeriod(left) &&
      validPeriod(right) &&
      left.start === right.start &&
      left.end === right.end)
  );
}

function supportsBasis(basis: FinanceAccountingBasis, source: FinanceMoneySource): boolean {
  const kind = FINANCE_AMOUNT_CONTRACTS[source]?.kind;
  if (!kind || basis.kind === 'unknown') return false;
  if (basis.kind === 'recorded') return true;
  if (basis.kind === 'cash' || basis.kind === 'accrual') return kind === 'transaction';
  return (
    kind === { position: 'balance', commitment: 'commitment', allocation: 'allocation' }[basis.kind]
  );
}

export function reconcileFinanceMoney(
  input: FinanceReconciliationInput,
): FinanceReconciliationResult {
  const { basis } = input;
  const issues = new Set<FinanceReconciliationIssue>();
  const currency = financeCurrencyCode(input.currency);
  const currencyScale = financeCurrencyScale(input.currency);
  const ids = new Set(basis.sourceReadIds);
  const reads = input.sourceReads.filter((read) => ids.has(read.id));
  const records = input.records.filter((record) => ids.has(record.source.sourceReadId));
  if (!currency || currencyScale === null) issues.add('currency_unknown');
  if (basis.kind === 'unknown' || !basis.reference?.trim()) issues.add('basis_unknown');
  const operational = ['recorded', 'commitment', 'allocation'].includes(basis.kind);
  if (
    basis.reconciliation !== 'reconciled' &&
    !(operational && basis.reconciliation === 'not_applicable')
  ) {
    issues.add('basis_unreconciled');
  }
  if (
    (basis.kind === 'cash' || basis.kind === 'accrual' || basis.period !== null) &&
    !validPeriod(basis.period)
  ) {
    issues.add('period_mismatch');
  }
  if (!ids.size || [...ids].some((id) => !reads.some((read) => read.id === id)))
    issues.add('missing_source');
  if (
    ids.size !== basis.sourceReadIds.length ||
    new Set(reads.map((read) => read.id)).size !== reads.length
  ) {
    issues.add('duplicate_source');
  }
  if (ids.size > 1 && basis.overlap !== 'verified_disjoint') issues.add('source_overlap_unknown');
  const measures = reads.map((read) =>
    FINANCE_AMOUNT_CONTRACTS[read.sourceField]?.kind === 'balance'
      ? 'account_balance'
      : read.sourceField,
  );
  if (new Set(measures).size > 1) {
    issues.add('incompatible_sources');
  }
  for (const read of reads) {
    if (read.nonprofitId !== input.nonprofitId) issues.add('tenant_mismatch');
    if (read.authorized !== true) issues.add('unauthorized_source');
    if (read.sourcePresent !== true) issues.add('source_absent');
    if (read.status !== 'complete') issues.add('source_incomplete');
    if (
      read.rowCount === null ||
      !Number.isSafeInteger(read.rowCount) ||
      read.rowCount < 0 ||
      read.rowCount !== records.filter((record) => record.source.sourceReadId === read.id).length
    )
      issues.add('row_count_mismatch');
    if (!hasFinanceCurrencyEvidence(read.currencyEvidence)) issues.add('currency_evidence_missing');
    if (financeCurrencyScale(read.currency) === null) issues.add('currency_unknown');
    else if (financeCurrencyCode(read.currency) !== currency) issues.add('currency_mismatch');
    if (!day(read.asOf) || !read.dateField?.trim()) issues.add('date_provenance_missing');
    if (!samePeriod(read.period, basis.period)) issues.add('period_mismatch');
    if (!supportsBasis(basis, read.sourceField)) issues.add('incompatible_sources');
  }
  const physical = new Set<string>();
  const external = new Set<string>();
  let sum = 0n;
  for (const record of records) {
    const source = record.source;
    const read = reads.find((receipt) => receipt.id === source.sourceReadId);
    if (source.nonprofitId !== input.nonprofitId) issues.add('tenant_mismatch');
    if (read && read.sourceField !== source.sourceField) issues.add('source_mismatch');
    const physicalId = JSON.stringify([
      source.nonprofitId,
      source.sourceField.split('.')[0],
      source.id,
    ]);
    if (physical.has(physicalId)) issues.add('duplicate_record');
    physical.add(physicalId);
    if (source.sourceSystem && source.sourceRecordId) {
      const externalId = JSON.stringify([
        source.nonprofitId,
        source.sourceSystem,
        source.sourceRecordId,
      ]);
      if (external.has(externalId)) issues.add('duplicate_record');
      external.add(externalId);
    }
    if (basis.period) {
      const date = day(source.effectiveDate);
      if (!date) issues.add('date_provenance_missing');
      else if (date < basis.period.start || date > basis.period.end) issues.add('period_mismatch');
    }
    if (
      record.status !== 'known' ||
      record.amountMinor === null ||
      !Number.isSafeInteger(record.amountMinor)
    )
      issues.add('money_withheld');
    else {
      if (record.currency !== currency || record.currencyScale !== currencyScale)
        issues.add('currency_mismatch');
      sum += BigInt(record.amountMinor);
    }
  }
  const max = BigInt(Number.MAX_SAFE_INTEGER);
  if (sum < -max || sum > max) issues.add('unsafe_total');
  const dates = reads.map((read) => read.asOf).filter((date): date is string => day(date) !== null);
  dates.sort((left, right) => Date.parse(left) - Date.parse(right));
  return {
    status: issues.size ? 'withheld' : records.length ? 'known' : 'empty',
    amountMinor: issues.size ? null : Number(sum),
    currency,
    currencyScale,
    sourcePresent: reads.some((read) => read.sourcePresent === true),
    asOf: dates[0] ?? null,
    basisKind: basis.kind,
    basisReference: basis.reference,
    reconciliation: basis.reconciliation,
    includedRecordIds: records.map((record) => record.source.id),
    includedSourceReadIds: [...ids],
    excludedSourceReadIds: input.sourceReads
      .filter((read) => !ids.has(read.id))
      .map((read) => read.id),
    issues: [...issues],
  };
}
