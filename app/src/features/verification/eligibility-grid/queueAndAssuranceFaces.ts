/**
 * Pure stencil model builders for Verification Eligibility Grid cards 1 through 4:
 * Verification queue (`actions`), Waiting for approval (`figure`),
 * Assurance tiers (`chart: donut`), and Program rule packs (`checklist`).
 */
import type {
  ActionsModel,
  ChartModel,
  ChecklistModel,
  FigureModel,
  StencilStatus,
  StencilView,
} from '@features/widgets';
import type { VerificationOverview } from '@api/domains/eligibilityVerification';
import {
  WAITING_FOR_APPROVAL_COPY,
  buildVerificationQueueRows,
  sanitizeVerificationText,
  type VerificationQueueRow,
} from './eligibilityGridModel';

function countText(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

function queueStatus(row: VerificationQueueRow): StencilStatus {
  const tone = row.action === 'Approve' ? 'warn' : row.action === 'Review' ? 'ok' : 'quiet';
  return { label: `${row.tierLabel} · ${row.action}`, tone };
}

export function verificationQueueActionsModel(
  overview: VerificationOverview | null,
  view: Pick<StencilView, 'visibility'>,
): ActionsModel {
  const zeroLine = 'No pending receipts or open verification links in the queue.';
  if (!overview) {
    return { total: 0, unit: 'in queue', items: [], zeroLine };
  }
  const { readyToApproveCount, inProgressCount } = overview.queue;
  const { allRows } = buildVerificationQueueRows(overview);
  const total = allRows.length;
  const unit =
    total === 0
      ? 'in queue'
      : `waiting (${countText(readyToApproveCount)} ready to approve · ${countText(inProgressCount)} in progress)`;

  if (total === 0 || view.visibility === 'summary') {
    return { total, unit, items: [], zeroLine };
  }

  return {
    total,
    unit,
    items: allRows.map((row) => ({
      id: row.id,
      title: row.name,
      detail: row.sourceAndBand,
      status: queueStatus(row),
    })),
    zeroLine,
    action: { label: 'Review queue' },
  };
}

export function waitingForApprovalFigureModel(
  overview: VerificationOverview | null,
  view: Pick<StencilView, 'visibility'>,
): FigureModel {
  const ready = overview?.queue.readyToApproveCount ?? 0;
  const waitHours = overview?.queue.oldestWaitHours ?? 0;
  const oldestLabel = ready > 0 ? `${waitHours}h` : '0h';
  return {
    value: {
      display: countText(ready),
      unit: ready === 1 ? 'receipt' : 'receipts',
      zero: ready === 0,
    },
    status: {
      label: `Oldest wait ${oldestLabel}`,
      tone: ready === 0 ? 'ok' : 'warn',
    },
    line: WAITING_FOR_APPROVAL_COPY,
    ...(view.visibility === 'summary' ? {} : { action: { label: 'Approve pending' } }),
  };
}

export function assuranceTiersChartModel(
  overview: VerificationOverview | null,
  view: Pick<StencilView, 'visibility'>,
): ChartModel {
  const shares = overview?.assuranceTiers;
  const verified = shares?.verifiedHouseholds ?? 0;
  const rings =
    verified === 0 || !shares
      ? []
      : [
          {
            id: 'tier-1',
            label: 'Tier 1 (source)',
            display: `${shares.tier1Source}%`,
            pct: shares.tier1Source,
          },
          {
            id: 'tier-2',
            label: 'Tier 2 (documents)',
            display: `${shares.tier2Documents}%`,
            pct: shares.tier2Documents,
          },
          {
            id: 'tier-3',
            label: 'Tier 3 (self-attested)',
            display: `${shares.tier3SelfAttested}%`,
            pct: shares.tier3SelfAttested,
          },
        ];

  return {
    headline: {
      display: countText(verified),
      unit: 'verified',
      zero: verified === 0,
    },
    line:
      view.visibility === 'summary'
        ? 'Totals only.'
        : 'Verified households by source, documents, and self-attestation.',
    plot: { variant: 'donut', rings },
    plotLabel: 'Assurance tier shares across verified households',
    zeroLine: 'No approved verification receipts yet.',
    ...(view.visibility === 'summary' ? {} : { action: { label: 'Inspect tiers' } }),
  };
}

export function programRulePacksChecklistModel(
  overview: VerificationOverview | null,
  view: Pick<StencilView, 'visibility'>,
): ChecklistModel {
  const limits = overview?.incomeLimits ?? [];
  const total = limits.length;
  const done = limits.filter((l) => l.maxPercent > 0 && l.proofValidDays > 0).length;
  const zeroLine = 'No program income rule packs recorded yet.';

  if (total === 0 || view.visibility === 'summary') {
    return { done, total, items: [], zeroLine };
  }

  return {
    done,
    total,
    items: limits.map((limit) => ({
      id: limit.id,
      title: sanitizeVerificationText(limit.programName, 'Program rule'),
      detail: `<=${Math.round(limit.maxPercent)}% ${limit.incomeBasis === 'fpl' ? 'FPL' : 'AMI'}`,
      state: 'done' as const,
      due: `${limit.proofValidDays} days`,
    })),
    zeroLine,
    action: { label: 'Edit rules' },
  };
}
