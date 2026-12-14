/**
 * Disbursement cards 6-10 for planned_surfaces.financials_disbursements:
 * 6. Payees (1x1), 7. Bank and books (1x1, max 2), 8. Runway (1x1),
 * 9. Approval trail (2x1, max 3), 10. Next drawdown (2x1).
 */
import { Building2, CheckCircle2, FileSpreadsheet, Landmark, Link2 } from 'lucide-react';
import {
  v8Usd,
  type CardModule,
  type FeedModel,
  type FigureModel,
  type RosterModel,
  type StencilView,
} from '@features/widgets';
import { useDisbursementsData } from '../DisbursementsDataContext';
import {
  MAX_APPROVAL_TRAIL_ROWS,
  MAX_BANK_AND_BOOKS_ROWS,
  MISSING_W9_BLOCKED_NOTE,
} from '../disbursementsGuards';
import { S1X1, S2X1, S4X1, buildDisbursementModule } from './disbursementCardShared';
import {
  useApprovalTrailExpanded,
  useBankAndBooksExpanded,
  usePayeesExpanded,
} from './disbursementLedgerDossierExpanded';
import {
  useDisbursementRunwayExpanded,
  useNextDrawdownExpanded,
} from './disbursementLedgerRunwayDrawdownExpanded';

function usePayeesFigure(_view: StencilView): FigureModel {
  const { model } = useDisbursementsData();
  const count = model?.landlordAndUtilityCount ?? 0;
  const missing = model?.missingW9Count ?? 0;
  return {
    value: { display: String(count), zero: count === 0, unit: count === 1 ? 'payee' : 'payees' },
    status:
      missing > 0
        ? { label: `${missing} missing a W-9`, tone: 'warn' }
        : { label: 'W-9s verified', tone: 'ok' },
    line: MISSING_W9_BLOCKED_NOTE,
  };
}

function useBankAndBooksRoster(view: StencilView): RosterModel {
  const { model } = useDisbursementsData();
  const rows = (model?.bankAndBooksRows ?? []).slice(0, MAX_BANK_AND_BOOKS_ROWS);
  const summary = view.visibility === 'summary';
  const connected = rows.filter((r) => r.connected).length;
  const disconnected = rows.length - connected;
  const byStatus = [
    ...(connected > 0 ? [{ label: 'Connected', tone: 'ok' as const, count: connected }] : []),
    ...(disconnected > 0
      ? [{ label: 'Not connected', tone: 'warn' as const, count: disconnected }]
      : []),
  ];

  return {
    total: rows.length,
    unit: rows.length === 1 ? 'connection' : 'connections',
    members: summary
      ? []
      : rows.map((row) => ({
          id: row.key,
          title: row.label,
          status: { label: row.syncLabel, tone: row.connected ? 'ok' : 'warn' },
          kind: 'organization' as const,
        })),
    byStatus,
    zeroLine: 'No bank or books connections configured.',
    action: summary ? undefined : { label: 'Manage connections' },
  };
}

function useDisbursementRunwayFigure(_view: StencilView): FigureModel {
  const { model } = useDisbursementsData();
  if (model && model.runwayMonths !== null) {
    return {
      value: {
        display: model.runwayMonths.toFixed(1),
        zero: model.runwayMonths === 0,
        unit: 'months',
      },
      line: model.runwayNote,
    };
  }
  if (model && model.runwayUnrestrictedDollars !== null) {
    return {
      value: {
        display: v8Usd(model.runwayUnrestrictedDollars),
        zero: model.runwayUnrestrictedDollars === 0,
        unit: 'unrestricted',
      },
      line: model.runwayNote,
    };
  }
  return {
    value: { display: 'Unknown' },
    status: { label: 'Not recorded', tone: 'quiet' },
    line: 'Unrestricted cash not yet recorded. Restricted funds not counted.',
  };
}

function useApprovalTrailFeed(view: StencilView): FeedModel {
  const { model } = useDisbursementsData();
  const rows = (model?.approvalTrailRows ?? []).slice(0, MAX_APPROVAL_TRAIL_ROWS);
  const summary = view.visibility === 'summary';
  return {
    entries: rows.map((row) => {
      const actors =
        row.requesterName && row.approverName
          ? `${row.requesterName} -> ${row.approverName}`
          : row.initialsChain;
      return {
        id: row.id,
        title: summary ? 'Dual-approved disbursement' : `${row.amountFormatted} · ${row.payeeName}`,
        detail: summary ? undefined : `${row.residentLabel} · ${actors}`,
        at: row.approvedAtIso ?? row.dateLabel,
        when: row.dateLabel,
      };
    }),
    span: 'approved',
    zeroLine: 'No dual-approved disbursements recorded yet.',
  };
}

function useNextDrawdownFigure(_view: StencilView): FigureModel {
  const { model } = useDisbursementsData();
  const dollars = model?.nextDrawdownDollars ?? 0;
  const receipts = model?.nextDrawdownReceiptCount ?? 0;
  const dueLabel = model?.nextDrawdownDueLabel ?? 'No due date set';
  return {
    value: { display: v8Usd(dollars), zero: dollars === 0, unit: 'drawdown' },
    line: `Due ${dueLabel} · ${receipts} receipt-backed ${receipts === 1 ? 'payment' : 'payments'}`,
    action: { label: 'Open drawdown packet', target: { category: 'drawdown-packet' } },
  };
}

export const PAYEES_CARD: CardModule = buildDisbursementModule({
  key: 'payees',
  title: 'Payees',
  group: 'accounts-and-payroll',
  presets: [S1X1, S2X1],
  defaultSize: S1X1,
  icon: Building2,
  stencil: { kind: 'figure', useModel: usePayeesFigure },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: usePayeesExpanded },
});

export const BANK_AND_BOOKS_CARD: CardModule = buildDisbursementModule({
  key: 'bank-and-books',
  title: 'Bank and books',
  group: 'accounts-and-payroll',
  presets: [S1X1, S2X1],
  defaultSize: S1X1,
  icon: Link2,
  stencil: { kind: 'roster', useModel: useBankAndBooksRoster },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: useBankAndBooksExpanded },
});

export const DISBURSEMENT_RUNWAY_CARD: CardModule = buildDisbursementModule({
  key: 'disbursement-runway',
  title: 'Runway',
  group: 'money-totals',
  presets: [S1X1, S2X1],
  defaultSize: S1X1,
  icon: Landmark,
  stencil: { kind: 'figure', useModel: useDisbursementRunwayFigure },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useDisbursementRunwayExpanded },
});

export const APPROVAL_TRAIL_CARD: CardModule = buildDisbursementModule({
  key: 'approval-trail',
  title: 'Approval trail',
  group: 'money-totals',
  presets: [S2X1, S4X1],
  defaultSize: S2X1,
  icon: CheckCircle2,
  stencil: { kind: 'feed', useModel: useApprovalTrailFeed },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: useApprovalTrailExpanded },
});

export const NEXT_DRAWDOWN_CARD: CardModule = buildDisbursementModule({
  key: 'next-drawdown',
  title: 'Next drawdown',
  group: 'grants',
  presets: [S2X1, S4X1],
  defaultSize: S2X1,
  icon: FileSpreadsheet,
  stencil: { kind: 'figure', useModel: useNextDrawdownFigure },
  expanded: { kind: 'creator-studio', shape: 'wide', useModel: useNextDrawdownExpanded },
});
