import type { ReportMetricSnapshot, ReportSourceSnapshot } from '@features/artifacts';
import type { TaxGiftLike, TaxSummary } from './taxSummaryModel';
import { money } from './taxSummaryTables';

/**
 * The figures of the tax summary (T404): one source, the gifts read, and
 * eight metrics with provenance. Every gap the model names becomes a
 * provenance gap on the metrics it moves, and a metric with a material gap
 * reads partial. Split from the builder the way the board package splits its
 * metrics, so each file stays readable.
 */
export interface TaxSummaryFiguresInput {
  nonprofitId: string;
  confirmedAt: string;
  currency: string;
  donations: readonly TaxGiftLike[];
}

type Gap = ReportMetricSnapshot['provenance']['gaps'][number];

function gapsFor(
  report: TaxSummary,
): Record<'dates' | 'deductible' | 'donors' | 'currency', Gap[]> {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  return {
    dates: report.undatedGifts
      ? [
          {
            severity: 'material',
            statement: `${n(report.undatedGifts, 'gift carries', 'gifts carry')} no received or created date and cannot be placed in a month.`,
            remedy: 'Record the received date on the gift in Money In, then prepare again.',
          },
        ]
      : [],
    deductible: report.deductibleFallbacks
      ? [
          {
            severity: 'material',
            statement: `${n(report.deductibleFallbacks, 'gift carries', 'gifts carry')} no recorded deductible amount; the full gift amount stands in.`,
            remedy:
              'Record the deductible amount where goods or services were given in return, then prepare again.',
          },
        ]
      : [],
    donors: report.unidentifiedGifts
      ? [
          {
            severity: 'context',
            statement: `${n(report.unidentifiedGifts, 'gift is', 'gifts are')} anonymous or ${report.unidentifiedGifts === 1 ? 'names' : 'name'} no donor and ${report.unidentifiedGifts === 1 ? 'is' : 'are'} not in this count.`,
          },
        ]
      : [],
    currency: report.foreignCurrencyGifts
      ? [
          {
            severity: 'material',
            statement: `${n(report.foreignCurrencyGifts, 'gift is', 'gifts are')} recorded in another currency and summed without conversion.`,
          },
        ]
      : [],
  };
}

export function taxSummaryFigures(
  setup: TaxSummaryFiguresInput,
  report: TaxSummary,
): { sources: ReportSourceSnapshot[]; metrics: ReportMetricSnapshot[] } {
  const rows = setup.donations.length;
  const sources: ReportSourceSnapshot[] = [
    {
      id: 'read:donations',
      nonprofitId: setup.nonprofitId,
      recordId: 'donations',
      dateField: 'received_date',
      state: 'complete',
      observedAt: setup.confirmedAt,
      value: { rows, counted: report.giftsReceived, year: report.year },
      evidenceRef: null,
    },
  ];
  const gaps = gapsFor(report);
  const base = {
    nonprofitId: setup.nonprofitId,
    grantId: null,
    periodStart: report.periodStart,
    periodEnd: report.periodEnd,
    population: null,
    denominator: null,
    sourceIds: ['read:donations'],
  };
  const metric = (
    id: string,
    label: string,
    value: number,
    unit: 'money' | 'count',
    role: ReportMetricSnapshot['role'],
    formula: string,
    metricGaps: Gap[],
  ): ReportMetricSnapshot => ({
    ...base,
    id: `tax:${id}`,
    label,
    value,
    unit,
    currency: unit === 'money' ? setup.currency : null,
    state: metricGaps.some((gap) => gap.severity !== 'context') ? 'partial' : 'complete',
    role,
    provenance: {
      id: `tax:${id}`,
      label,
      displayValue: unit === 'money' ? `${money(value)} ${setup.currency}` : String(value),
      formula,
      sources: [
        {
          label: `Completed gifts dated in ${report.year}, on received date, else created date`,
          kind: 'workspace',
          rowCount: rows,
        },
      ],
      gaps: metricGaps,
      asOf: setup.confirmedAt,
    },
  });
  const inYear = `Completed gifts whose received date, or created date when none is recorded, falls in ${report.year}`;
  const metrics: ReportMetricSnapshot[] = [
    metric(
      'gifts',
      'Gifts received',
      report.giftsReceived,
      'count',
      'actual',
      `${inYear}, counted.`,
      gaps.dates,
    ),
    metric(
      'total',
      'Total received',
      report.totalReceived,
      'money',
      'actual',
      `${inYear}, gift amounts summed.`,
      [...gaps.dates, ...gaps.currency],
    ),
    metric(
      'deductible',
      'Deductible total',
      report.deductibleTotal,
      'money',
      'derived',
      'The recorded deductible amount of each counted gift, or its full amount when none is recorded, summed.',
      [...gaps.deductible, ...gaps.dates, ...gaps.currency],
    ),
    metric(
      'cash',
      'Cash gifts',
      report.cashTotal,
      'money',
      'actual',
      `${inYear} and not marked noncash, summed.`,
      [...gaps.dates, ...gaps.currency],
    ),
    metric(
      'noncash',
      'Noncash gifts',
      report.noncashTotal,
      'money',
      'actual',
      `${inYear} and marked noncash, summed at the recorded value.`,
      [...gaps.dates, ...gaps.currency],
    ),
    metric(
      'donors',
      'Distinct donors',
      report.distinctDonors,
      'count',
      'derived',
      'Counted gifts grouped by donor record, else donor email, else donor name; anonymous gifts are left out.',
      [...gaps.donors, ...gaps.dates],
    ),
    metric(
      'acknowledgment',
      'Gifts of 250.00 or more',
      report.acknowledgment.gifts,
      'count',
      'derived',
      'Counted gifts whose amount is 250.00 or more: the written-acknowledgment threshold in IRS Publication 1771.',
      gaps.dates,
    ),
    metric(
      'appraisal',
      'Noncash gifts of 5,000.00 or more',
      report.appraisal.gifts,
      'count',
      'derived',
      'Counted gifts marked noncash whose recorded value is 5,000.00 or more: the qualified-appraisal threshold for Form 8283.',
      gaps.dates,
    ),
  ];
  return { sources, metrics };
}
