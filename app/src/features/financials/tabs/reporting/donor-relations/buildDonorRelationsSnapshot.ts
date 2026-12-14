import {
  validateSavedReport,
  type ReportMetadata,
  type ReportMetricSnapshot,
  type ReportNode,
  type ReportSnapshot,
  type ReportSourceSnapshot,
} from '@features/artifacts';
import {
  buildDonorRelationsReport,
  type DonorGiftLike,
  type DonorRelationsReport,
} from './donorRelationsModel';
import { DONOR_TABLE_CAP, donorTable, heading, money, paragraph } from './donorRelationsTables';

/**
 * The donor relations template (T404, donor half): recorded gifts by donor
 * for one calendar year, prepared into a report document the Studio edits.
 * Replaces the jsPDF "Donor Relations Report" under Settings > Export &
 * reports. The six headline figures are metrics with provenance; the donor
 * list is a document table the Excel export reads back as numbers. Every
 * figure names what it read and what it could not, and the document is
 * validated against the report contract before it is handed back.
 * Persistence stays with the caller.
 */
export const DONOR_RELATIONS_TEMPLATE = {
  id: 'mind-light-donor-relations-report',
  version: '1',
  issuer: 'Mind Light',
  jurisdiction: 'Internal management use',
  framework:
    'Unaudited management report of recorded gifts by donor for one calendar year. It is not a tax filing and not a substitute for the written acknowledgments IRS Publication 1771 asks a charity to give its donors.',
  effectiveDate: '2026-09-22',
  sourceUrl: 'https://mindlight.studio',
  requiredFields: ['recipient', 'preparer', 'reviewer'],
  customization:
    'Issuer homepage reference. This saved structure is an internal donor relations report prepared from recorded gifts; it is not a tax document and carries no donor contact details.',
} as const;

export interface DonorRelationsSetup {
  nonprofitId: string;
  organizationName: string;
  actorId: string;
  year: number;
  recipient: string;
  preparer: string;
  reviewer: string;
  /** ISO instant the person confirmed the preparation. */
  confirmedAt: string;
  currency: string;
}

export interface DonorRelationsSnapshotRequest {
  artifactId: string;
  donations: readonly DonorGiftLike[];
  brand: ReportMetadata['brand'];
  setup: DonorRelationsSetup;
}

export interface DonorRelationsSnapshotResult {
  doc: ReportSnapshot | null;
  issues: string[];
}

type Gaps = ReportMetricSnapshot['provenance']['gaps'];

function figures(
  request: DonorRelationsSnapshotRequest,
  report: DonorRelationsReport,
): { sources: ReportSourceSnapshot[]; metrics: ReportMetricSnapshot[] } {
  const { setup } = request;
  const { period } = report;
  const observedAt = setup.confirmedAt;
  const sources: ReportSourceSnapshot[] = [
    {
      id: 'read:donations',
      nonprofitId: setup.nonprofitId,
      recordId: 'donations',
      dateField: 'received_date',
      state: report.undatedGifts ? 'partial' : 'complete',
      observedAt,
      value: { rows: report.rowsRead },
      evidenceRef: null,
    },
  ];
  const undated: Gaps = report.undatedGifts
    ? [
        {
          severity: 'material',
          statement: `${report.undatedGifts} ${report.undatedGifts === 1 ? 'gift carries' : 'gifts carry'} neither a received date nor a created date and could not be placed in a year.`,
          remedy: 'Add the received date in Money In, then prepare the report again.',
        },
      ]
    : [];
  const unnamed: Gaps = report.unnamedGifts
    ? [
        {
          severity: 'material',
          statement: `${report.unnamedGifts} ${report.unnamedGifts === 1 ? 'gift' : 'gifts'} in ${period.label} ${report.unnamedGifts === 1 ? 'carries' : 'carry'} no donor name, so the donor counts group ${report.unnamedGifts === 1 ? 'it' : 'them'} by what the row does carry.`,
          remedy: 'Name the donor in Money In, then prepare the report again.',
        },
      ]
    : [];
  const base = {
    nonprofitId: setup.nonprofitId,
    grantId: null,
    periodStart: period.start,
    periodEnd: period.end,
    population: null,
    denominator: null,
  };
  const metric = (
    id: string,
    label: string,
    value: number,
    unit: 'count' | 'money',
    role: ReportMetricSnapshot['role'],
    formula: string,
    gaps: Gaps,
  ): ReportMetricSnapshot => ({
    ...base,
    id: `dr:${id}`,
    label,
    value,
    unit,
    currency: unit === 'money' ? setup.currency : null,
    state: gaps.some((gap) => gap.severity !== 'context') ? 'partial' : 'complete',
    role,
    sourceIds: ['read:donations'],
    provenance: {
      id: `dr:${id}`,
      label,
      displayValue: unit === 'money' ? `${money(value)} ${setup.currency}` : String(value),
      formula,
      sources: [{ label: 'Recorded gifts', kind: 'workspace', rowCount: report.rowsRead }],
      gaps,
      asOf: observedAt,
    },
  });
  const inYear = `dated in ${period.label} by received date, else by the date the row was created, with status completed or unset`;
  const metrics: ReportMetricSnapshot[] = [
    metric(
      'donors',
      'Donors',
      report.donorCount,
      'count',
      'derived',
      `Distinct donors with a gift ${inYear}, grouped by donor id, else email, else name; anonymous gifts form one row.`,
      [...undated, ...unnamed],
    ),
    metric('gifts', 'Gifts', report.giftCount, 'count', 'actual', `Gifts ${inYear}.`, undated),
    metric(
      'total',
      'Total received',
      report.totalReceived,
      'money',
      'actual',
      `Sum of the amount of every gift ${inYear}.`,
      undated,
    ),
    metric(
      'average',
      'Average gift',
      report.averageGift,
      'money',
      'derived',
      'Total received divided by the number of gifts.',
      undated,
    ),
    metric(
      'first-time',
      'First-time donors',
      report.firstTimeDonors,
      'count',
      'derived',
      `Named donors whose earliest recorded gift, across every gift read, falls in ${period.label}. The Anonymous row is not classified.`,
      [...undated, ...unnamed],
    ),
    metric(
      'returning',
      'Returning donors',
      report.returningDonors,
      'count',
      'derived',
      `Named donors who gave in ${period.label} and had given before it. The Anonymous row is not classified.`,
      [...undated, ...unnamed],
    ),
  ];
  return { sources, metrics };
}

export function buildDonorRelationsSnapshot(
  request: DonorRelationsSnapshotRequest,
): DonorRelationsSnapshotResult {
  try {
    const { artifactId, setup, brand } = structuredClone(request);
    const issues: string[] = [];
    for (const field of ['recipient', 'preparer', 'reviewer'] as const)
      if (!setup[field].trim()) issues.push(`The report ${field} is not selected.`);
    const report = buildDonorRelationsReport({ year: setup.year, donations: request.donations });
    const { sources, metrics } = figures(request, report);
    issues.push(...report.issues);
    if (report.donors.length > DONOR_TABLE_CAP)
      issues.push(
        `The donor table lists the top ${DONOR_TABLE_CAP} of ${report.donors.length} donors by total; the figures above count every donor.`,
      );
    const uniqueIssues = [...new Set(issues)];
    const { period } = report;
    const doc: ReportSnapshot = {
      type: 'doc',
      attrs: {
        reporting: {
          schemaVersion: 1,
          reportId: artifactId,
          title: `Donor relations, ${period.label}`,
          scope: {
            nonprofitId: setup.nonprofitId,
            grantId: null,
            programIds: [],
            reportFamily: 'donor-relations',
            periodStart: period.start,
            periodEnd: period.end,
            bounds: 'inclusive',
            recipient: setup.recipient,
            dueOn: null,
            preparer: setup.preparer,
            reviewer: setup.reviewer,
          },
          template: {
            ...DONOR_RELATIONS_TEMPLATE,
            requiredFields: [...DONOR_RELATIONS_TEMPLATE.requiredFields],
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
          `Draft prepared from the gifts recorded for ${period.label}. Donors are named as their gifts record them; no contact details leave with this report. Read the gaps before sharing.`,
        ),
        heading('Summary'),
        ...metrics.map((m): ReportNode => ({ type: 'reportMetric', attrs: { metricId: m.id } })),
        heading('By donor'),
        ...(report.donors.length
          ? [donorTable(report.donors, setup.currency)]
          : [paragraph(`No gifts were recorded for ${period.label}.`)]),
        heading('Notes'),
        paragraph(''),
        heading('Sources and gaps'),
        ...(uniqueIssues.length
          ? uniqueIssues.map(paragraph)
          : [paragraph('Every gift read carries a date and a donor.')]),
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
