import {
  validateSavedReport,
  type ReportMetadata,
  type ReportMetricSnapshot,
  type ReportNode,
  type ReportSnapshot,
} from '@features/artifacts';
import {
  buildBoardMoneyPack,
  type BoardPackDonation,
  type BoardPackTxn,
} from '../../../utils/boardMoneyPackModel';
import { boardPackageMetrics } from './boardPackageMetrics';
import type { ReportingMonth } from './period';
import { periodInstants } from './period';

/**
 * The board package template (T402): the first finance report the Studio
 * edits. One completed month, prepared from the organization's recorded
 * transactions, gifts and bank balance into a report document whose figures
 * are metrics with provenance and whose words are the person's to write.
 *
 * Same discipline as the grant report builder: every figure names what it
 * read and what it could not, an unknown balance is a null with a gap rather
 * than a zero, and the document is validated against the report contract
 * before it is handed back. Persistence stays with the caller.
 */
export const BOARD_PACKAGE_TEMPLATE = {
  id: 'mind-light-board-package',
  version: '1',
  issuer: 'Mind Light',
  jurisdiction: 'Internal management use',
  framework:
    'Unaudited management report. Net asset classes follow the ASC 958 vocabulary; this is not a GAAP statement.',
  effectiveDate: '2026-09-15',
  sourceUrl: 'https://mindlight.studio',
  requiredFields: ['recipient', 'preparer', 'reviewer'],
  customization:
    'Issuer homepage reference. This saved structure is an internal board package prepared from recorded transactions, gifts and bank balances; it is not an audited financial statement.',
} as const;

export interface BoardPackageSetup {
  nonprofitId: string;
  organizationName: string;
  actorId: string;
  month: ReportingMonth;
  recipient: string;
  preparer: string;
  reviewer: string;
  /** ISO instant the person confirmed the preparation. */
  confirmedAt: string;
  currency: string;
  /** The cash balance when connected accounts or the fund register report one; null when unknown. */
  cashOnHand: number | null;
  cashAsOf: string | null;
  /**
   * Whether the cash figure came from connected accounts or the recorded fund
   * register. Threads the `cashSource` flag from `useFinancialsLogic` so the
   * board package states the figure's true provenance instead of labeling
   * every non-null balance a connected bank balance.
   */
  cashSource?: 'accounts' | 'fund_register';
}

export interface BoardPackageSnapshotRequest {
  artifactId: string;
  transactions: readonly BoardPackTxn[];
  donations: readonly BoardPackDonation[];
  brand: ReportMetadata['brand'];
  setup: BoardPackageSetup;
}

export interface BoardPackageSnapshotResult {
  doc: ReportSnapshot | null;
  issues: string[];
}

const paragraph = (text: string): ReportNode => ({
  type: 'paragraph',
  content: text ? [{ type: 'text', text }] : [],
});
const heading = (text: string): ReportNode => ({
  type: 'heading',
  attrs: { level: 2 },
  content: [{ type: 'text', text }],
});
const metricNode = (metric: ReportMetricSnapshot): ReportNode => ({
  type: 'reportMetric',
  attrs: { metricId: metric.id },
});

export function buildBoardPackageSnapshot(
  request: BoardPackageSnapshotRequest,
): BoardPackageSnapshotResult {
  try {
    const { artifactId, setup, brand } = structuredClone(request);
    const cashSourceLabel =
      setup.cashSource === 'fund_register' ? 'recorded fund balances' : 'bank balances';
    const issues: string[] = [];
    for (const field of ['recipient', 'preparer', 'reviewer'] as const)
      if (!setup[field].trim()) issues.push(`The report ${field} is not selected.`);
    const period = periodInstants(setup.month);
    const pack = buildBoardMoneyPack({
      transactions: request.transactions,
      donations: request.donations,
      period,
      asOf: setup.confirmedAt,
    });
    const inPeriod = (iso: string | null | undefined) => {
      const t = iso ? Date.parse(iso) : NaN;
      return Number.isFinite(t) && t >= Date.parse(period.start) && t <= Date.parse(period.end);
    };
    const periodTransactions = request.transactions.filter((t) =>
      inPeriod(t.transaction_date),
    ).length;
    const periodDonations = request.donations.filter((d) => inPeriod(d.created_at)).length;
    const { sources, metrics } = boardPackageMetrics(
      request,
      setup,
      pack,
      periodTransactions,
      periodDonations,
    );

    issues.push(
      ...pack.incompleteness,
      ...metrics.flatMap((metric) => metric.provenance.gaps.map((gap) => gap.statement)),
    );
    const uniqueIssues = [...new Set(issues)];

    const doc: ReportSnapshot = {
      type: 'doc',
      attrs: {
        reporting: {
          schemaVersion: 1,
          reportId: artifactId,
          title: `Board package, ${setup.month.label}`,
          scope: {
            nonprofitId: setup.nonprofitId,
            grantId: null,
            programIds: [],
            reportFamily: 'board-package',
            periodStart: setup.month.periodStart,
            periodEnd: setup.month.periodEnd,
            bounds: 'inclusive',
            recipient: setup.recipient,
            dueOn: null,
            preparer: setup.preparer,
            reviewer: setup.reviewer,
          },
          template: {
            ...BOARD_PACKAGE_TEMPLATE,
            requiredFields: [...BOARD_PACKAGE_TEMPLATE.requiredFields],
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
          `Draft prepared from recorded transactions, gifts and ${cashSourceLabel} for ${setup.month.label}. Review the coding gaps before sharing.`,
        ),
        heading('Memo from the Executive Director'),
        paragraph(''),
        heading('Money in and out'),
        ...metrics.filter((metric) => metric.id !== 'board:cash-on-hand').map(metricNode),
        heading('Cash position'),
        metricNode(metrics[metrics.length - 1]),
        heading('Coding and sources'),
        ...(uniqueIssues.length
          ? uniqueIssues.map(paragraph)
          : [
              paragraph(
                `Every transaction in the month is coded and the ${setup.cashSource === 'fund_register' ? 'fund register is recorded' : 'bank balance is connected'}.`,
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
