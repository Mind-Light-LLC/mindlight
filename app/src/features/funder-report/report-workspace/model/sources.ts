import type { GrantReportDataset, GrantReportLoadResult } from '@api';
import type { ReportDataState, ReportJson, ReportSourceSnapshot } from '@features/artifacts';
import { inPeriod, measurementPeriod, validDate, fundedProgramIds } from '../../reportScope';
import { readFields, readNames, type ReadName } from './validation';
import type { GrantReportSnapshotSetup } from './types';

export type ReadStates = Record<ReadName, ReportDataState>;
export const currencyCaveat =
  'Reporting currency is declared by the nonprofit. Source records have no verified currency field; no currency conversion was performed.';
export const observationCaveat =
  'Source pages were read independently during the recorded observation window; they are not a shared point-in-time database snapshot.';
export const recipientCaveat =
  "Recipient requirements are unselected. This internal management draft has not been checked against a funder's required format.";
// Existing inflow names in world-model/registry/catalog.ts; this adapter does not infer direction.
const knownInflows = new Set([
  'income',
  'donation',
  'grant_received',
  'deposit',
  'transfer_in',
  'refund_received',
]);

export function readStates(loaded: GrantReportLoadResult, issues: string[]): ReadStates {
  const states = {} as ReadStates;
  for (const name of readNames) {
    const receipt = loaded.reads[name];
    const flag = loaded.data![readFields[name]];
    const length = loaded.data![name].length;
    states[name] =
      receipt?.status === 'complete' &&
      flag === 'complete' &&
      receipt.error === null &&
      receipt.rows === length &&
      receipt.count === length &&
      Number.isSafeInteger(receipt.pages) &&
      receipt.pages > 0
        ? 'complete'
        : !receipt
          ? 'missing'
          : receipt.status === 'failed' || flag === 'failed'
            ? 'failed'
            : 'partial';
    if (states[name] !== 'complete')
      issues.push(
        `${name} source coverage is ${states[name]}; complete figures are unavailable. ${receipt?.error?.message ?? 'Reload the source.'}`,
      );
  }
  return states;
}

export function scopedTransactions(
  data: GrantReportDataset,
  setup: GrantReportSnapshotSetup,
): GrantReportDataset['transactions'] {
  const approved = data.allocations.filter(
    (row) => row.grant_id === data.grantId && row.status === 'approved',
  );
  const ids = new Set(approved.map((row) => row.id));
  const programs = new Set(fundedProgramIds(approved));
  return data.transactions.filter(
    (row) =>
      !knownInflows.has(row.transaction_type?.toLowerCase() ?? '') &&
      (row.grant_id === data.grantId ||
        ids.has(row.allocation_id ?? '') ||
        (!row.grant_id && programs.has(row.program_id ?? ''))) &&
      (!validDate(row.transaction_date) ||
        inPeriod(row.transaction_date, { start: setup.periodStart, end: setup.periodEnd })),
  );
}

export function sourceCodingIssues(
  data: GrantReportDataset,
  setup: GrantReportSnapshotSetup,
): string[] {
  const issues: string[] = [];
  const programs = new Set(data.programs.map((row) => row.id));
  if (
    data.allocations.some(
      (row) =>
        row.grant_id === data.grantId &&
        row.status === 'approved' &&
        (!validDate(row.time_window_start) || row.time_window_start <= setup.periodEnd) &&
        (!validDate(row.time_window_end) || row.time_window_end >= setup.periodStart) &&
        (!row.program_id || !programs.has(row.program_id)),
    )
  )
    issues.push(
      'Source coding is incomplete: an approved allocation has no confirmed program for this period. Confirm the program before using the spending total.',
    );
  if (
    scopedTransactions(data, setup).some(
      (row) =>
        !['expense', 'payroll', 'bill', 'purchase'].includes(
          row.transaction_type?.toLowerCase() ?? '',
        ),
    )
  )
    issues.push(
      'Source coding is incomplete: a relevant record has a missing or unsupported transaction type. Classify the source record before using the spending total.',
    );
  return issues;
}

function pick(row: object, keys: string[]): ReportJson {
  const result: Record<string, ReportJson> = {};
  const record = row as Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if (value === null || (key === 'amount_awarded' && value === undefined)) result[key] = null;
    else if (
      typeof value === 'string' ||
      typeof value === 'boolean' ||
      (typeof value === 'number' && Number.isFinite(value))
    )
      result[key] = value;
    else throw new Error('A captured source field is invalid.');
  }
  return result;
}

export function captureSources(
  loaded: GrantReportLoadResult,
  setup: GrantReportSnapshotSetup,
  states: ReadStates,
): ReportSourceSnapshot[] {
  const data = loaded.data!;
  const sources: ReportSourceSnapshot[] = [];
  const add = (
    id: string,
    recordId: string,
    dateField: string,
    state: ReportDataState,
    value: ReportJson,
    observedAt = loaded.observation.finishedAt,
  ) =>
    sources.push({
      id,
      nonprofitId: setup.nonprofitId,
      recordId,
      dateField,
      state,
      observedAt,
      value,
      evidenceRef: null,
    });
  const allocations = data.allocations.filter((row) => row.grant_id === data.grantId);
  const programs = new Set(fundedProgramIds(allocations));
  add(
    `grant:${data.grantId}`,
    data.grantId,
    'project_period_start,project_period_end',
    'complete',
    pick(data.grant, [
      'id',
      'nonprofit_id',
      'title',
      'grant_name',
      'funder_name',
      'project_period_start',
      'project_period_end',
      'amount_awarded',
    ]),
  );
  for (const row of allocations)
    add(
      `allocation:${row.id}`,
      row.id,
      'time_window_start,time_window_end',
      states.allocations,
      pick(row, [
        'id',
        'nonprofit_id',
        'grant_id',
        'program_id',
        'allocated_amount',
        'status',
        'time_window_start',
        'time_window_end',
      ]),
    );
  for (const row of scopedTransactions(data, setup))
    add(
      `transaction:${row.id}`,
      row.id,
      'transaction_date',
      states.transactions,
      pick(row, [
        'id',
        'nonprofit_id',
        'grant_id',
        'allocation_id',
        'program_id',
        'amount',
        'transaction_date',
        'transaction_type',
      ]),
    );
  for (const row of data.programs.filter((program) => programs.has(program.id)))
    add(
      `program:${row.id}`,
      row.id,
      'observation',
      states.programs,
      pick(row, ['id', 'nonprofit_id', 'name']),
    );
  for (const row of data.outcomes.filter((outcome) => programs.has(outcome.program_id ?? ''))) {
    const period = measurementPeriod(row.measurement_period);
    if (period && (period.end! < setup.periodStart || period.start! > setup.periodEnd)) continue;
    add(
      `outcome:${row.id}`,
      row.id,
      'measurement_period',
      states.outcomes,
      pick(row, [
        'id',
        'nonprofit_id',
        'program_id',
        'metric_name',
        'metric_target',
        'metric_achieved',
        'metric_unit',
        'measurement_period',
        'source_attribution',
      ]),
    );
  }
  for (const name of readNames) {
    const receipt = loaded.reads[name];
    add(`read:${name}`, `read:${name}`, 'observation', states[name], {
      status: states[name],
      rows: receipt?.rows ?? null,
      count: receipt?.count ?? null,
      pages: receipt?.pages ?? null,
      error: receipt?.error ? { code: receipt.error.code, message: receipt.error.message } : null,
      observation: { ...loaded.observation },
    });
  }
  add(
    'manual:reporting-currency',
    'manual:reporting-currency',
    'confirmedAt',
    'complete',
    {
      currency: setup.currency,
      singleCurrencyConfirmed: setup.singleCurrencyConfirmed,
      actorId: setup.actorId,
      confirmedAt: setup.confirmedAt,
      declaration: currencyCaveat,
      knownSourceCurrencies: [...(setup.knownSourceCurrencies ?? [])],
    },
    setup.confirmedAt,
  );
  add(
    'manual:report-setup',
    'manual:report-setup',
    'confirmedAt',
    'complete',
    {
      actorId: setup.actorId,
      confirmedAt: setup.confirmedAt,
      nonprofitId: setup.nonprofitId,
      grantId: setup.grantId,
      periodStart: setup.periodStart,
      periodEnd: setup.periodEnd,
      recipientRequirementsConfirmed: setup.recipientRequirementsConfirmed,
      narrativeOrigin: 'Nonprofit-authored text supplied with the confirmed setup.',
    },
    setup.confirmedAt,
  );
  return sources;
}
