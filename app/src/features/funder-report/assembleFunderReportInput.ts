import type { FunderReportInput } from '@lib/export/funderReport/model';
import {
  allocationCoversDate,
  derivePeriod,
  fundedProgramIds,
  inPeriod,
  measurementPeriod,
  validDate,
  validPeriod,
  uniqueSourceRows,
} from './reportScope';
import type { AssembleArgs } from './reportSourceTypes';

export type { AssembleArgs, GrantRecordLike, TransactionRowLike } from './reportSourceTypes';
export { derivePeriod, fundedProgramIds } from './reportScope';

const EXPENSE_TYPES = new Set(['expense', 'payroll', 'bill', 'purchase']);

function validMoneyCents(value: number): boolean {
  if (!Number.isFinite(value) || value < 0) return false;
  const decimal = String(value).match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!decimal) return false;
  const cents = BigInt(decimal[1]) * 100n + BigInt((decimal[2] ?? '').padEnd(2, '0'));
  return cents <= BigInt(Number.MAX_SAFE_INTEGER);
}

export function assembleFunderReportInput(args: AssembleArgs): FunderReportInput {
  const scopeIssues = new Set<string>();
  const spendingIssues = new Set<string>();
  const allocationRows = uniqueSourceRows(
    args.allocations.filter((a) => a.nonprofit_id === args.nonprofitId),
    (a) => a.grant_id === args.grantId,
  );
  const allocations = allocationRows.rows;
  if (allocationRows.conflicts)
    spendingIssues.add('Conflicting allocation records must be refreshed.');
  const programIds = new Set(fundedProgramIds(allocations));
  const approved = new Map(
    allocations.filter((a) => a.status === 'approved').map((a) => [a.id, a]),
  );
  const grant =
    args.grant?.id === args.grantId && args.grant.nonprofit_id === args.nonprofitId
      ? args.grant
      : null;
  if (!grant)
    spendingIssues.add('The selected awarded grant could not be confirmed for this organization.');
  if (args.allocationRead !== 'complete')
    spendingIssues.add('The approved allocation source has not been read completely.');
  if (args.programRead !== 'complete')
    scopeIssues.add('Program details have not been read completely.');
  if (args.outcomeRead !== 'complete')
    scopeIssues.add('Outcome coverage has not been read completely.');
  const period = args.period ?? derivePeriod(grant, allocations);
  if (!args.nonprofitId || !args.grantId || !validPeriod(period)) {
    spendingIssues.add('Select an organization, awarded grant and valid reporting period.');
  }
  const invalidAllocation = allocations.some(
    (a) =>
      a.status === 'approved' && (!Number.isFinite(a.allocated_amount) || a.allocated_amount < 0),
  );
  if (invalidAllocation)
    scopeIssues.add('An approved allocation has an invalid amount. Correct its source record.');
  const spend: FunderReportInput['spend'][number][] = [];
  const transactions = uniqueSourceRows(
    args.transactions.filter((row) => row.nonprofit_id === args.nonprofitId),
    (row) =>
      row.grant_id === args.grantId ||
      approved.has(row.allocation_id) ||
      (!row.grant_id && programIds.has(row.program_id)),
  );
  if (transactions.conflicts)
    spendingIssues.add('Conflicting transaction records must be refreshed.');
  for (const row of transactions.rows) {
    if (
      row.nonprofit_id !== args.nonprofitId ||
      !EXPENSE_TYPES.has(row.transaction_type?.toLowerCase())
    )
      continue;
    const allocation = row.allocation_id ? approved.get(row.allocation_id) : undefined;
    if (row.grant_id && row.grant_id !== args.grantId && !allocation) continue;
    const relevant =
      allocation ||
      row.grant_id === args.grantId ||
      (!row.grant_id && programIds.has(row.program_id));
    if (!relevant) continue;
    if (
      validDate(row.transaction_date) &&
      validPeriod(period) &&
      (row.transaction_date < period.start || row.transaction_date > period.end)
    )
      continue;
    if (
      !allocation ||
      (row.grant_id && row.grant_id !== args.grantId) ||
      (row.program_id && row.program_id !== allocation.program_id) ||
      !inPeriod(row.transaction_date, period) ||
      !allocationCoversDate(allocation, row.transaction_date)
    ) {
      spendingIssues.add(
        'Some expenses lack consistent grant, allocation, program or date attribution. Review their coding.',
      );
      continue;
    }
    const normalizedAmount = typeof row.amount === 'number' ? Math.abs(row.amount) : Number.NaN;
    if (!row.id || !validMoneyCents(normalizedAmount)) {
      spendingIssues.add(
        'An expense is duplicated or has an invalid or unnormalized amount. Reconcile its source.',
      );
      continue;
    }
    spend.push({
      program_id: allocation.program_id,
      amount: normalizedAmount,
      sourceId: row.id,
      allocationId: allocation.id,
      transactionDate: row.transaction_date,
    });
  }
  const outcomes = args.outcomes.filter((row) => {
    if (row.nonprofit_id !== args.nonprofitId || !programIds.has(row.program_id)) return false;
    const measured = measurementPeriod(row.measurement_period);
    if (!measured || !validPeriod(period)) {
      scopeIssues.add('Some outcomes lack a valid measurement period and are excluded.');
      return false;
    }
    if (measured.end < period.start || measured.start > period.end) return false;
    if (measured.start < period.start || measured.end > period.end) {
      scopeIssues.add('Some outcomes span more than this reporting period and cannot be prorated.');
      return false;
    }
    if (
      ![...approved.values()].some(
        (a) =>
          a.program_id === row.program_id &&
          allocationCoversDate(a, measured.start) &&
          allocationCoversDate(a, measured.end),
      )
    ) {
      scopeIssues.add(
        'Some outcome measurement periods are not covered by an approved allocation.',
      );
      return false;
    }
    return true;
  });
  const amountAwarded =
    typeof grant?.amount_awarded === 'number' &&
    Number.isFinite(grant.amount_awarded) &&
    grant.amount_awarded >= 0
      ? grant.amount_awarded
      : null;
  const spendBasis: FunderReportInput['spendBasis'] =
    validDate(grant?.project_period_start) && period.start === grant?.project_period_start
      ? 'project-to-date'
      : 'reporting-period';
  return {
    organizationName: args.organizationName,
    funderName: grant?.funder_name ?? null,
    grantTitle: grant?.title ?? grant?.grant_name ?? null,
    amountAwarded,
    periodStart: period.start,
    periodEnd: period.end,
    programs: args.programs.filter((p) => programIds.has(p.id)),
    allocations: invalidAllocation || allocationRows.conflicts ? [] : allocations,
    outcomes,
    spend,
    spendReadStatus: args.transactionRead ?? 'unverified',
    allocationReadStatus: args.allocationRead ?? 'unverified',
    spendBasis,
    spendingIssues: [...spendingIssues],
    scopeIssues: [...scopeIssues],
    narrative: args.narrative,
    asOf: args.asOf ?? new Date().toISOString(),
  };
}
