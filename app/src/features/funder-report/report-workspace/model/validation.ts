import { z } from 'zod';
import type { GrantReportDataset } from '@api';
import { validDate, validPeriod } from '../../reportScope';
import type { GrantReportSnapshotRequest, GrantReportSnapshotSetup } from './types';

export const readFields = {
  allocations: 'allocationRead',
  transactions: 'transactionRead',
  programs: 'programRead',
  outcomes: 'outcomeRead',
} as const;
export type ReadName = keyof typeof readFields;
export const readNames = Object.keys(readFields) as ReadName[];
const nonempty = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

export function inputIssues(request: GrantReportSnapshotRequest): string[] {
  const { artifactId, loaded, setup, brand } = request;
  const data = loaded.data;
  if (!data || !['complete', 'partial'].includes(loaded.status))
    return [
      'No confirmed grant data is available. Load the awarded grant before creating a report.',
    ];
  const issues: string[] = [];
  if (!z.uuid().safeParse(artifactId).success)
    issues.push('Create a report with a valid artifact UUID.');
  if (![setup.nonprofitId, setup.grantId, setup.organizationName, setup.actorId].every(nonempty))
    issues.push('Confirm the organization, awarded grant, organization name, and signed-in actor.');
  if (
    data.nonprofitId !== setup.nonprofitId ||
    data.grantId !== setup.grantId ||
    data.grant.id !== setup.grantId ||
    data.grant.nonprofit_id !== setup.nonprofitId
  )
    issues.push(
      'The loaded organization or awarded grant differs from the confirmed report scope. Reload.',
    );
  if (brand.theme.orgName !== setup.organizationName)
    issues.push('Capture branding for the selected organization.');
  if (
    !validPeriod({ start: setup.periodStart, end: setup.periodEnd }) ||
    (setup.dueOn !== null && !validDate(setup.dueOn))
  )
    issues.push('Choose valid inclusive report dates and due date.');
  const times = [setup.confirmedAt, loaded.observation.startedAt, loaded.observation.finishedAt];
  if (
    times.some((value) => !z.iso.datetime({ offset: true }).safeParse(value).success) ||
    Date.parse(loaded.observation.startedAt) > Date.parse(loaded.observation.finishedAt) ||
    loaded.observation.consistency !== 'independent-pages'
  )
    issues.push(
      'The source observation or human confirmation time is invalid. Reload and confirm the report.',
    );
  for (const key of readNames) {
    const rows = data[key];
    if (
      rows.some((row) => !nonempty(row.id) || row.nonprofit_id !== setup.nonprofitId) ||
      new Set(rows.map((row) => row.id)).size !== rows.length
    )
      issues.push(
        `The ${key} source has duplicate identities or mismatched organization records. Reload and reconcile it.`,
      );
  }
  if (
    typeof setup.narrative.activities !== 'string' ||
    typeof setup.narrative.challenges !== 'string'
  )
    issues.push('Report narrative must be text supplied by the nonprofit.');
  return [...issues, ...currencyIssues(setup)];
}

function currencyIssues(setup: GrantReportSnapshotSetup): string[] {
  const currencyCatalog = Intl as typeof Intl & {
    supportedValuesOf?: (key: 'currency') => string[];
  };
  if (!currencyCatalog.supportedValuesOf)
    return [
      'Your browser cannot verify the reporting currency. Update the browser before creating this report.',
    ];
  if (
    !/^[A-Z]{3}$/.test(setup.currency) ||
    !currencyCatalog.supportedValuesOf('currency').includes(setup.currency)
  )
    return ['Select an explicit supported ISO reporting currency. No currency is assumed.'];
  const precision = new Intl.NumberFormat('en', {
    style: 'currency',
    currency: setup.currency,
  }).resolvedOptions();
  if (precision.maximumFractionDigits !== 2)
    return [
      'This grant workflow supports only currencies with two minor-unit decimals. Use a supported currency after reconciling source records; no conversion is performed.',
    ];
  if (setup.singleCurrencyConfirmed !== true)
    return ['Confirm that every included monetary record uses the declared reporting currency.'];
  if (setup.knownSourceCurrencies?.some((currency) => currency !== setup.currency))
    return [
      'Known mixed or conflicting source currency prevents this report. Reconcile the source currencies first.',
    ];
  return [];
}

function exactCents(amount: number): number | null {
  if (!Number.isFinite(amount) || amount < 0) return null;
  const decimal = String(amount).match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!decimal) return null;
  const cents = BigInt(decimal[1]) * 100n + BigInt((decimal[2] ?? '').padEnd(2, '0'));
  return cents <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(cents) : null;
}

export function moneyIssues(
  data: GrantReportDataset,
  transactions: GrantReportDataset['transactions'],
  currency: string,
): string[] {
  const money = [
    ...data.allocations.filter((row) => row.grant_id === data.grantId),
    ...transactions,
  ];
  let totalCents = 0;
  for (const row of money) {
    const record = row as unknown as Record<string, unknown>;
    if (
      ['currency', 'currency_code'].some(
        (key) => key in record && record[key] !== null && record[key] !== currency,
      )
    )
      return [
        'Known mixed or conflicting source currency prevents this report. Reconcile the source currencies first.',
      ];
    const isAllocation = 'allocated_amount' in row;
    const rawAmount = isAllocation ? row.allocated_amount : row.amount;
    if (rawAmount === null) continue;
    const amount = !isAllocation && typeof rawAmount === 'number' ? Math.abs(rawAmount) : rawAmount;
    const cents = exactCents(amount);
    if (cents === null)
      return [
        'A scoped monetary amount cannot be represented safely in cents. Correct the source amount; the report will not round it.',
      ];
    totalCents += cents;
    if (!Number.isSafeInteger(totalCents))
      return [
        'Scoped monetary totals exceed safe precision. Reconcile the source amounts before reporting.',
      ];
  }
  return [];
}
