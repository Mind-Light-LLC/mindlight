import {
  validateSavedReport,
  type ReportMetadata,
  type ReportMetricSnapshot,
  type ReportNode,
  type ReportSnapshot,
  type ReportSourceSnapshot,
} from '@features/artifacts';
import {
  buildRestrictedFundsRollforward,
  type DonationLike,
  type FundRecord,
  type InflowLike,
  type ReleaseRecord,
  type RestrictedFundsRollforward,
  type RollforwardPeriod,
} from './restrictedFundsModel';
import { classTable, fundTable, heading, money, paragraph } from './restrictedFundsTables';

/**
 * The restricted funds rollforward template (T402, third template): net
 * assets with donor restrictions rolled forward over a fiscal period, by
 * restriction class and by named fund, prepared into a report document the
 * Studio edits. The four headline figures are metrics with provenance; the
 * two tables are document tables the Excel export reads back as numbers.
 * Same discipline as the other templates: every figure names what it read
 * and what it could not, and the document is validated against the report
 * contract before it is handed back. Persistence stays with the caller.
 */
export const RESTRICTED_FUNDS_TEMPLATE = {
  id: 'mind-light-restricted-funds-rollforward',
  version: '1',
  issuer: 'Mind Light',
  jurisdiction: 'Internal management use',
  framework:
    'Unaudited management report. Net assets with donor restrictions follow the ASC 958 vocabulary (purpose or time, perpetual); releases are the recorded releases from restriction. This is not a GAAP statement.',
  effectiveDate: '2026-09-17',
  sourceUrl: 'https://mindlight.studio',
  requiredFields: ['recipient', 'preparer', 'reviewer'],
  customization:
    'Issuer homepage reference. This saved structure is an internal restricted funds report prepared from recorded receipts, the Funds register and recorded releases; it is not an audited financial statement.',
} as const;

export interface RestrictedFundsSetup {
  nonprofitId: string;
  organizationName: string;
  actorId: string;
  period: RollforwardPeriod;
  recipient: string;
  preparer: string;
  reviewer: string;
  /** ISO instant the person confirmed the preparation. */
  confirmedAt: string;
  currency: string;
}

export interface RestrictedFundsSnapshotRequest {
  artifactId: string;
  transactions: readonly InflowLike[];
  donations: readonly DonationLike[];
  funds: readonly FundRecord[];
  releases: readonly ReleaseRecord[];
  programNames: Readonly<Record<string, string>>;
  brand: ReportMetadata['brand'];
  setup: RestrictedFundsSetup;
}

export interface RestrictedFundsSnapshotResult {
  doc: ReportSnapshot | null;
  issues: string[];
}

function figures(
  request: RestrictedFundsSnapshotRequest,
  report: RestrictedFundsRollforward,
): { sources: ReportSourceSnapshot[]; metrics: ReportMetricSnapshot[] } {
  const { setup } = request;
  const observedAt = setup.confirmedAt;
  const rowsOf = {
    'read:transactions': request.transactions.length,
    'read:donations': request.donations.length,
    'read:funds': request.funds.length,
    'read:releases': request.releases.length,
  };
  const recordOf: Record<string, [string, string]> = {
    'read:transactions': ['financial_transactions', 'transaction_date'],
    'read:donations': ['donations', 'created_at'],
    'read:funds': ['nonprofit_funds', 'created_at'],
    'read:releases': ['net_asset_releases', 'released_on'],
  };
  const sources: ReportSourceSnapshot[] = Object.entries(recordOf).map(
    ([id, [recordId, dateField]]) => ({
      id,
      nonprofitId: setup.nonprofitId,
      recordId,
      dateField,
      state: id === 'read:releases' && !report.releaseRecords ? 'partial' : 'complete',
      observedAt,
      value: { rows: rowsOf[id as keyof typeof rowsOf] },
      evidenceRef: null,
    }),
  );
  const sourceLabel: Record<string, string> = {
    'read:releases': 'Recorded releases from restriction',
    'read:funds': 'The Funds register',
  };
  const gaps = {
    releases: report.releaseRecords
      ? []
      : [
          {
            severity: 'material' as const,
            statement: `No releases from restriction are readable for ${report.period.label}; the closing balances assume none.`,
            remedy:
              'Record the releases in Funds, or ask a founder, executive director, owner or admin to prepare this report.',
          },
        ],
    unclassified: report.unclassifiedAdditions
      ? [
          {
            severity: 'material' as const,
            statement: `${money(report.unclassifiedAdditions)} ${setup.currency} of receipts in the period carry no restriction class and are excluded from the restricted totals.`,
            remedy: 'Classify them in Spending or Money In, then prepare the report again.',
          },
        ]
      : [],
    opening:
      report.earliestRecord && report.earliestRecord > report.period.start
        ? [
            {
              severity: 'context' as const,
              statement: `The earliest record read is dated ${report.earliestRecord}; the opening balance is what the ledger holds, not an audited carry-forward.`,
            },
          ]
        : [],
  };
  const base = {
    nonprofitId: setup.nonprofitId,
    grantId: null,
    periodStart: report.period.start,
    periodEnd: report.period.end,
    population: null,
    denominator: null,
    unit: 'money',
    currency: setup.currency,
  };
  const metric = (
    id: string,
    label: string,
    value: number,
    role: ReportMetricSnapshot['role'],
    formula: string,
    sourceIds: string[],
    metricGaps: ReportMetricSnapshot['provenance']['gaps'],
  ): ReportMetricSnapshot => ({
    ...base,
    id: `rf:${id}`,
    label,
    value,
    state: metricGaps.some((gap) => gap.severity !== 'context') ? 'partial' : 'complete',
    role,
    sourceIds,
    provenance: {
      id: `rf:${id}`,
      label,
      displayValue: `${money(value)} ${setup.currency}`,
      formula,
      sources: sourceIds.map((sourceId) => ({
        label:
          sourceLabel[sourceId] ?? 'Recorded receipts and completed gifts with a restriction class',
        kind: 'workspace' as const,
        rowCount: rowsOf[sourceId as keyof typeof rowsOf] ?? 0,
      })),
      gaps: metricGaps,
      asOf: observedAt,
    },
  });
  const inflowSources = ['read:transactions', 'read:donations', 'read:funds'];
  const metrics: ReportMetricSnapshot[] = [
    metric(
      'opening',
      'Restricted net assets, opening',
      report.restrictedOpening,
      'derived',
      `Restricted receipts minus recorded releases dated before ${report.period.start}, as the ledger holds them.`,
      [...inflowSources, 'read:releases'],
      [...gaps.opening, ...gaps.unclassified],
    ),
    metric(
      'additions',
      'Restricted receipts in the period',
      report.restrictedAdditions,
      'actual',
      'Income transactions and completed gifts dated in the period whose fund or restriction class is with donor restrictions.',
      inflowSources,
      gaps.unclassified,
    ),
    metric(
      'releases',
      'Released from restriction',
      report.releases,
      'actual',
      'Recorded releases from restriction dated in the period, by the fund they release.',
      ['read:releases'],
      gaps.releases,
    ),
    metric(
      'closing',
      'Restricted net assets, closing',
      report.restrictedClosing,
      'derived',
      'Opening plus receipts minus releases.',
      [...inflowSources, 'read:releases'],
      [...gaps.opening, ...gaps.unclassified, ...gaps.releases],
    ),
  ];
  return { sources, metrics };
}

export function buildRestrictedFundsSnapshot(
  request: RestrictedFundsSnapshotRequest,
): RestrictedFundsSnapshotResult {
  try {
    const { artifactId, setup, brand } = structuredClone(request);
    const issues: string[] = [];
    for (const field of ['recipient', 'preparer', 'reviewer'] as const)
      if (!setup[field].trim()) issues.push(`The report ${field} is not selected.`);
    const report = buildRestrictedFundsRollforward({
      period: setup.period,
      transactions: request.transactions,
      donations: request.donations,
      funds: request.funds,
      releases: request.releases,
      programNames: request.programNames,
    });
    const { sources, metrics } = figures(request, report);
    issues.push(...report.issues);
    const uniqueIssues = [...new Set(issues)];
    const doc: ReportSnapshot = {
      type: 'doc',
      attrs: {
        reporting: {
          schemaVersion: 1,
          reportId: artifactId,
          title: `Restricted funds, ${setup.period.label}`,
          scope: {
            nonprofitId: setup.nonprofitId,
            grantId: null,
            programIds: [],
            reportFamily: 'restricted-funds-rollforward',
            periodStart: setup.period.start,
            periodEnd: setup.period.end,
            bounds: 'inclusive',
            recipient: setup.recipient,
            dueOn: null,
            preparer: setup.preparer,
            reviewer: setup.reviewer,
          },
          template: {
            ...RESTRICTED_FUNDS_TEMPLATE,
            requiredFields: [...RESTRICTED_FUNDS_TEMPLATE.requiredFields],
          },
          brand,
          metrics,
          sources,
          review: {
            status: 'draft',
            reviewerId: null,
            reviewedRevision: null,
            reviewedAt: null,
            reviewedArtifactId: null,
            reviewedCheckpointId: null,
          },
        },
      },
      content: [
        paragraph(
          `Draft prepared from recorded receipts, the Funds register and recorded releases for ${setup.period.label}. Review the classification gaps before sharing.`,
        ),
        heading('Summary'),
        ...metrics.map((m): ReportNode => ({ type: 'reportMetric', attrs: { metricId: m.id } })),
        heading('By restriction class'),
        classTable(report, setup.currency),
        heading('By named fund'),
        ...(report.funds.length
          ? [fundTable(report, setup.currency)]
          : [paragraph('No restricted funds are named in the Funds register.')]),
        heading('Notes on restrictions and releases'),
        paragraph(''),
        heading('Classification and sources'),
        ...(uniqueIssues.length
          ? uniqueIssues.map(paragraph)
          : [
              paragraph(
                'Every receipt in the period carries a restriction class and the releases are recorded.',
              ),
            ]),
      ],
    };
    const checked = validateSavedReport({
      artifactId,
      nonprofitId: setup.nonprofitId,
      checkpointId: 'unsaved-validation',
      version: 1,
      savedAt: setup.confirmedAt,
      actorId: setup.actorId,
      doc,
    });
    return checked.value
      ? { doc: checked.value.doc, issues: uniqueIssues }
      : { doc: null, issues: checked.issues };
  } catch {
    return {
      doc: null,
      issues: ['Report inputs are invalid. Reload the finance data and try again.'],
    };
  }
}
