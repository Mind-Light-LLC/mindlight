/**
 * Pure stencil model builders for Verification Eligibility Grid cards 5 through 9:
 * Eligibility passes (`figure`), Expiring proofs (`figure`),
 * Emergency exceptions (`roster`), Sources (`roster`), and What we keep (`figure`).
 */
import type { FigureModel, RosterModel, StencilView } from '@features/widgets';
import type { VerificationOverview } from '@api/domains/eligibilityVerification';
import {
  EMERGENCY_EXCEPTION_COPY,
  NO_WALLET_CONFIDENTIAL_COPY,
  WHAT_WE_KEEP_LISTS,
  buildSourceConnectorRows,
  sanitizeVerificationText,
} from './eligibilityGridModel';

function countText(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

export const SOURCE_CONNECTOR_IDS = [
  'bank_and_payroll',
  'irs_transcript_8821',
  'utility_account',
] as const;

export const SOURCE_CONNECTOR_DETAILS: Readonly<
  Record<(typeof SOURCE_CONNECTOR_IDS)[number], string>
> = {
  bank_and_payroll: 'Automated deposit verification',
  irs_transcript_8821: 'Consent form verification',
  utility_account: 'Utility proof link',
};

export function eligibilityPassesFigureModel(
  overview: VerificationOverview | null,
  view: Pick<StencilView, 'visibility'>,
): FigureModel {
  const wallet = overview?.walletPasses ?? {
    apple: 0,
    google: 0,
    link: 0,
    totalActive: 0,
    partnerReusesThisMonth: 0,
  };
  const { apple, google, link, totalActive, partnerReusesThisMonth } = wallet;
  return {
    value: {
      display: countText(totalActive),
      unit: totalActive === 1 ? 'active pass' : 'active passes',
      zero: totalActive === 0,
    },
    status: {
      label: `${countText(partnerReusesThisMonth)} partner reuses this month`,
      tone: partnerReusesThisMonth > 0 ? 'ok' : 'quiet',
    },
    line:
      view.visibility === 'summary'
        ? 'Totals only.'
        : `Apple Wallet ${apple}, Google Wallet ${google}, Link ${link}. ${NO_WALLET_CONFIDENTIAL_COPY}.`,
    ...(view.visibility === 'summary' ? {} : { action: { label: 'Inspect passes' } }),
  };
}

export function expiringProofsFigureModel(
  overview: VerificationOverview | null,
  view: Pick<StencilView, 'visibility'>,
): FigureModel {
  const summary = overview?.expiringProofs ?? {
    expiringIn14DaysCount: 0,
    renewalTextsSentCount: 0,
    renewedCount: 0,
    receipts: [],
  };
  const { expiringIn14DaysCount, renewalTextsSentCount, renewedCount } = summary;
  return {
    value: {
      display: countText(expiringIn14DaysCount),
      unit: 'in 14 days',
      zero: expiringIn14DaysCount === 0,
    },
    status: {
      label: expiringIn14DaysCount === 0 ? 'Clear' : 'Renewals due',
      tone: expiringIn14DaysCount === 0 ? 'ok' : 'warn',
    },
    line:
      view.visibility === 'summary'
        ? 'Totals only.'
        : `${countText(renewalTextsSentCount)} renewal texts sent, ${countText(renewedCount)} renewed.`,
    ...(view.visibility === 'summary' ? {} : { action: { label: 'Review renewals' } }),
  };
}

export function emergencyExceptionsRosterModel(
  overview: VerificationOverview | null,
  view: Pick<StencilView, 'visibility'>,
): RosterModel {
  const items = overview?.emergencyExceptions.items ?? [];
  const total = overview?.emergencyExceptions.openCount ?? 0;
  const overdueCount = items.filter((item) => item.overdue).length;
  const clockCount = Math.max(0, items.length - overdueCount);
  const unit = total === 1 ? 'open exception' : 'open exceptions';

  const byStatus =
    total === 0
      ? [{ label: 'None open', tone: 'ok' as const, count: 0 }]
      : [
          ...(overdueCount > 0
            ? [{ label: 'Overdue', tone: 'danger' as const, count: overdueCount }]
            : []),
          ...(clockCount > 0
            ? [{ label: '14-day clock', tone: 'warn' as const, count: clockCount }]
            : []),
        ];

  if (total === 0 || view.visibility === 'summary') {
    return {
      total,
      unit,
      members: [],
      byStatus,
      zeroLine: EMERGENCY_EXCEPTION_COPY,
    };
  }

  return {
    total,
    unit,
    members: items.map((item) => ({
      id: item.receiptId,
      title: sanitizeVerificationText(item.householdName, 'Household'),
      detail: item.signingSupervisorId
        ? 'Supervisor signed'
        : `Placed ${item.placedAt.slice(0, 10)}`,
      kind: 'person' as const,
      status: item.overdue
        ? { label: '0d left (overdue)', tone: 'danger' as const }
        : { label: `${item.daysLeft}d left`, tone: 'warn' as const },
    })),
    byStatus,
    zeroLine: EMERGENCY_EXCEPTION_COPY,
    action: { label: 'Review exceptions' },
  };
}

export function sourcesRosterModel(
  view: Pick<StencilView, 'visibility'>,
  connectors?: ReadonlyArray<{ id: string; status: string }>,
): RosterModel {
  const rows = buildSourceConnectorRows(connectors);
  const connectedCount = rows.filter(([, status]) => status === 'Connected').length;
  const notConnectedCount = rows.length - connectedCount;
  const unit = `sources (${connectedCount} connected)`;
  const byStatus = [
    ...(connectedCount > 0
      ? [{ label: 'Connected', tone: 'ok' as const, count: connectedCount }]
      : []),
    { label: 'Not connected', tone: 'quiet' as const, count: notConnectedCount },
  ];

  if (view.visibility === 'summary') {
    return {
      total: rows.length,
      unit,
      members: [],
      byStatus,
      zeroLine: 'No verification sources configured.',
    };
  }

  return {
    total: rows.length,
    unit,
    members: rows.map(([label, status], idx) => {
      const id = SOURCE_CONNECTOR_IDS[idx] ?? `source-${idx}`;
      return {
        id,
        title: label,
        detail: SOURCE_CONNECTOR_DETAILS[id] ?? 'Verification source',
        kind: 'organization' as const,
        status: { label: status, tone: status === 'Connected' ? 'ok' : 'quiet' },
      };
    }),
    byStatus,
    zeroLine: 'No verification sources configured.',
    action: { label: 'Inspect sources' },
  };
}

export function whatWeKeepFigureModel(view: Pick<StencilView, 'visibility'>): FigureModel {
  const keptCount = WHAT_WE_KEEP_LISTS.kept.length;
  const neverKeptCount = WHAT_WE_KEEP_LISTS.neverKept.length;
  return {
    value: {
      display: countText(keptCount),
      unit: 'fields kept',
      zero: false,
    },
    status: {
      label: `${neverKeptCount} never kept`,
      tone: 'ok',
    },
    line:
      view.visibility === 'summary'
        ? 'Income band and percent only. Totals only.'
        : `Kept: ${WHAT_WE_KEEP_LISTS.kept.join(', ')}. Never kept: ${WHAT_WE_KEEP_LISTS.neverKept.join(', ')}.`,
    ...(view.visibility === 'summary' ? {} : { action: { label: 'Read privacy contract' } }),
  };
}
