import type { ReportMetricSnapshot, ReportSourceSnapshot } from '@features/artifacts';
import type { BoardMoneyPack } from '../../../utils/boardMoneyPackModel';
import type { BoardPackageSetup, BoardPackageSnapshotRequest } from './buildBoardPackageSnapshot';

/**
 * The figures of a board package as metrics with provenance, and the source
 * records they read. Split from the builder so each file stays readable; the
 * builder owns the document, this file owns what every number says about
 * itself: what it read, the rows behind it, and the gaps it carries.
 */
function money(value: number, currency: string): string {
  return `${value.toFixed(2)} ${currency}`;
}

export function boardPackageMetrics(
  request: BoardPackageSnapshotRequest,
  setup: BoardPackageSetup,
  pack: BoardMoneyPack,
  periodTransactions: number,
  periodDonations: number,
): { sources: ReportSourceSnapshot[]; metrics: ReportMetricSnapshot[] } {
  const cashKnown = setup.cashOnHand !== null && Number.isFinite(setup.cashOnHand);
  const observedAt = setup.confirmedAt;
  const cashSource = setup.cashSource ?? 'accounts';
  const cashFromFundRegister = cashSource === 'fund_register';
  // The balance's own date is a calendar day; the source record wants an
  // instant, so it is normalised, and falls back to the preparation time.
  // For the fund register there is no balance date, so the source record's
  // captured instant stays the preparation time: honest about when the
  // register was read.
  const cashObservedAt = (() => {
    const t = setup.cashAsOf ? Date.parse(setup.cashAsOf) : NaN;
    return Number.isFinite(t) ? new Date(t).toISOString() : observedAt;
  })();
  const cashSourceId = cashFromFundRegister ? 'read:fund-register' : 'read:bank-balance';
  const cashRecordId = cashFromFundRegister ? 'nonprofit_funds' : 'bank_balances';
  const cashDateField = cashFromFundRegister ? 'created_at' : 'as_of';
  const sources: ReportSourceSnapshot[] = [
    {
      id: 'read:transactions',
      nonprofitId: setup.nonprofitId,
      recordId: 'financial_transactions',
      dateField: 'transaction_date',
      state: 'complete',
      observedAt,
      value: { rows: request.transactions.length, rowsInPeriod: periodTransactions },
      evidenceRef: null,
    },
    {
      id: 'read:donations',
      nonprofitId: setup.nonprofitId,
      recordId: 'donations',
      dateField: 'created_at',
      state: 'complete',
      observedAt,
      value: { rows: request.donations.length, rowsInPeriod: periodDonations },
      evidenceRef: null,
    },
    {
      id: cashSourceId,
      nonprofitId: setup.nonprofitId,
      recordId: cashRecordId,
      dateField: cashDateField,
      state: cashKnown ? 'complete' : 'missing',
      observedAt: cashObservedAt,
      value: cashKnown ? { balance: setup.cashOnHand, asOf: setup.cashAsOf } : null,
      evidenceRef: null,
    },
  ];

  const base = {
    nonprofitId: setup.nonprofitId,
    grantId: null,
    periodStart: setup.month.periodStart,
    periodEnd: setup.month.periodEnd,
    population: null,
    denominator: null,
  };
  const codingGap =
    pack.uncodedExpenseCount > 0
      ? [
          {
            severity: 'material' as const,
            statement: `${pack.uncodedExpenseCount} ${pack.uncodedExpenseCount === 1 ? 'transaction' : 'transactions'} in the month still need coding; the figures include them uncoded.`,
            remedy: 'Code them in Spending, then refresh the source data.',
          },
        ]
      : [];
  const flow = (
    id: string,
    label: string,
    value: number,
    formula: string,
    rowCount: number,
    sourceIds: string[],
  ): ReportMetricSnapshot => ({
    ...base,
    id: `board:${id}`,
    label,
    value,
    state: pack.uncodedExpenseCount > 0 ? 'partial' : 'complete',
    unit: 'money',
    currency: setup.currency,
    role: 'actual',
    sourceIds,
    provenance: {
      id: `board:${id}`,
      label,
      displayValue: money(value, setup.currency),
      formula,
      sources: [
        {
          label: 'Recorded transactions and completed gifts in the month',
          kind: 'workspace',
          rowCount,
        },
      ],
      gaps: codingGap,
      asOf: observedAt,
    },
  });
  const incomeRows = pack.citations.find((c) => c.figure === 'Money in')?.recordCount ?? 0;
  const expenseRows = pack.citations.find((c) => c.figure === 'Money out')?.recordCount ?? 0;
  const metrics: ReportMetricSnapshot[] = [
    flow(
      'money-in',
      'Money in',
      pack.moneyIn,
      'Sum of income transactions and completed gifts dated in the month.',
      incomeRows,
      ['read:transactions', 'read:donations'],
    ),
    flow(
      'money-out',
      'Money out',
      pack.moneyOut,
      'Sum of expense, payroll and bill transactions dated in the month.',
      expenseRows,
      ['read:transactions'],
    ),
    flow(
      'restricted-in',
      'Restricted money in',
      pack.restricted,
      'Money in whose fund is temporarily or permanently restricted, or whose gift is marked restricted.',
      incomeRows,
      ['read:transactions', 'read:donations'],
    ),
    flow(
      'unrestricted-in',
      'Unrestricted money in',
      pack.unrestricted,
      'Money in that carries no donor restriction.',
      incomeRows,
      ['read:transactions', 'read:donations'],
    ),
    {
      ...base,
      id: 'board:cash-on-hand',
      label: 'Cash on hand',
      value: cashKnown ? setup.cashOnHand : null,
      state: cashKnown ? 'complete' : 'missing',
      unit: 'money',
      currency: setup.currency,
      role: 'actual',
      sourceIds: [cashSourceId],
      provenance: {
        id: 'board:cash-on-hand',
        label: 'Cash on hand',
        displayValue: cashKnown
          ? money(setup.cashOnHand as number, setup.currency)
          : 'Not available',
        formula: cashFromFundRegister
          ? 'The recorded fund register balance, not a period total.'
          : 'The connected bank balances as last reported, not a period total.',
        // No undefined keys: the report contract wants bounded JSON.
        sources: [
          {
            label: cashKnown
              ? cashFromFundRegister
                ? 'Recorded fund register'
                : 'Connected bank balances'
              : cashFromFundRegister
                ? 'No balance reported'
                : 'No bank balance reported',
            kind: cashFromFundRegister ? 'workspace' : 'integration',
            ...(setup.cashAsOf ? { detail: `As of ${setup.cashAsOf}` } : {}),
          },
        ],
        gaps: cashKnown
          ? []
          : [
              {
                severity: 'material' as const,
                statement: 'No bank balance is connected, so cash on hand is not stated.',
                remedy: 'Connect a bank account or record a balance in Funds, then refresh.',
              },
            ],
        // For connected accounts the balance date falls back to the
        // preparation instant; for the fund register there is no observation
        // date, so the as-of stays null rather than fabricating one.
        asOf: setup.cashAsOf ?? (cashFromFundRegister ? null : observedAt),
      },
    },
  ];
  return { sources, metrics };
}
