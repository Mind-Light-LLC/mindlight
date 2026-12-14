/** Disbursement cards 1-5 for planned_surfaces.financials_disbursements. */
import { AlertTriangle, Flame, HandCoins, ShieldCheck, UserCheck } from 'lucide-react';
import {
  v8Usd,
  type ActionsModel,
  type CardModule,
  type ChartModel,
  type FigureModel,
  type StencilView,
} from '@features/widgets';
import { useDisbursementsData } from '../DisbursementsDataContext';
import { MAX_PROOF_BACKED_FUND_ROWS, MAX_REQUEST_ROWS } from '../disbursementsGuards';
import {
  S1X1,
  S2X1,
  S2X2,
  S4X1,
  S4X2,
  buildDisbursementModule,
  disbursementViewOnly,
  useDisbursementCardState,
} from './disbursementCardShared';
import {
  useFundBurnExpanded,
  useProofBackedFundsExpanded,
} from './disbursementRequestChartsExpanded';
import {
  useAtClawbackRiskExpanded,
  useClientRequestsExpanded,
  useWaitingOnYouExpanded,
} from './disbursementRequestQueueExpanded';

export { disbursementViewOnly, useDisbursementCardState };

function useClientRequestsActions(view: StencilView): ActionsModel {
  const { model } = useDisbursementsData();
  const total = model?.stagedCount ?? 0;
  const summary = view.visibility === 'summary';
  return {
    total,
    unit: total === 1 ? 'request' : 'requests',
    items:
      summary || !model
        ? []
        : model.requestRows.slice(0, MAX_REQUEST_ROWS).map((row) => ({
            id: row.id,
            title: row.payeeForResident,
            detail: `${row.amountFormatted} · ${row.fundName} · ${row.proofOrBlockText}`,
            status: { label: row.lockChipLabel, tone: row.lockState === 'ready' ? 'ok' : 'warn' },
          })),
    zeroLine: 'No staged client assistance requests right now.',
    action: summary ? undefined : { label: 'Review payments' },
  };
}

function useProofBackedFundsChart(view: StencilView): ChartModel {
  const { model } = useDisbursementsData();
  const count = model?.totalRestrictedFunds ?? 0;
  const summary = view.visibility === 'summary';
  const topFund = model?.proofBackedFunds[0];
  const avgProof =
    model && model.proofBackedFunds.length > 0
      ? Math.round(
          model.proofBackedFunds.reduce((sum, f) => sum + f.proofBackedPercent, 0) /
            model.proofBackedFunds.length,
        )
      : 0;
  const rows =
    !model || count === 0
      ? []
      : summary
        ? [
            {
              id: 'restricted-funds',
              label: 'Restricted funds',
              display: `${count} tracked`,
              value: Math.min(100, avgProof),
              max: 100,
            },
          ]
        : model.proofBackedFunds.slice(0, MAX_PROOF_BACKED_FUND_ROWS).map((fund) => ({
            id: fund.fundId,
            label: fund.fundName,
            display: `${v8Usd(fund.spentDollars)} / ${v8Usd(fund.awardDollars)} · ${fund.proofBackedPercent}%`,
            value: fund.spentDollars,
            max: Math.max(1, fund.awardDollars),
          }));

  return {
    headline: {
      display: String(count),
      zero: count === 0,
      unit: count === 1 ? 'restricted fund' : 'restricted funds',
    },
    status: topFund
      ? {
          label: `${topFund.proofBackedPercent}% proof-backed`,
          tone: topFund.proofBackedPercent >= 80 ? 'ok' : 'warn',
        }
      : undefined,
    line: count > 0 ? `${count} restricted ${count === 1 ? 'fund' : 'funds'} tracked` : undefined,
    plot: { variant: 'meters', rows },
    plotLabel: summary ? 'Restricted funds summary.' : 'Proof-backed restricted funds.',
    zeroLine: 'No restricted assistance funds recorded yet.',
  };
}

function useAtClawbackRiskFigure(_view: StencilView): FigureModel {
  const { model } = useDisbursementsData();
  const dollars = model?.clawbackDollars ?? 0;
  const payments = model?.clawbackPaymentCount ?? 0;
  return {
    value: { display: v8Usd(dollars), zero: dollars === 0, unit: 'at risk' },
    status:
      payments > 0 ? { label: 'Proof expiring', tone: 'warn' } : { label: 'Protected', tone: 'ok' },
    line:
      payments === 0
        ? 'No payments face proof-expiry clawback.'
        : `${payments} ${payments === 1 ? 'payment' : 'payments'} whose proof expires before the grant period ends`,
  };
}

function useFundBurnFigure(_view: StencilView): FigureModel {
  const { model } = useDisbursementsData();
  const spentPct = model?.fundBurnSpentPercent ?? 0;
  const periodPct = model?.fundBurnPeriodPercent ?? 0;
  const verified = model?.verifiedHouseholdsCount ?? 0;
  return {
    value: { display: `${spentPct}%`, zero: spentPct === 0, unit: 'spent' },
    line: `${periodPct}% of grant period passed · ${verified} ${verified === 1 ? 'household' : 'households'} verified`,
  };
}

function useWaitingOnYouFigure(view: StencilView): FigureModel {
  const { model } = useDisbursementsData();
  const count = model?.waitingCount ?? 0;
  const dollars = model?.waitingDollars ?? 0;
  const selfBlocked = model?.waitingSelfBlockedCount ?? 0;
  const selfDetail =
    view.visibility !== 'summary' && selfBlocked > 0
      ? ` (${selfBlocked} requested by you need another Finance approver)`
      : '';
  return {
    value: { display: String(count), zero: count === 0, unit: 'waiting' },
    status:
      count > 0
        ? { label: 'Second approver', tone: 'warn' }
        : { label: 'All caught up', tone: 'ok' },
    line:
      count === 0
        ? 'Nothing is waiting on a second Finance approver.'
        : `${v8Usd(dollars)} waiting for a second approver from Finance${selfDetail}`,
  };
}

export const CLIENT_DISBURSEMENT_REQUESTS_CARD: CardModule = buildDisbursementModule({
  key: 'client-disbursement-requests',
  title: 'Client disbursement requests',
  group: 'money-totals',
  presets: [S2X1, S2X2, S4X2],
  defaultSize: S2X2,
  icon: HandCoins,
  stencil: { kind: 'actions', useModel: useClientRequestsActions },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useClientRequestsExpanded },
});

export const PROOF_BACKED_FUNDS_CARD: CardModule = buildDisbursementModule({
  key: 'proof-backed-funds',
  title: 'Proof-backed funds',
  group: 'grants',
  presets: [S2X1, S4X1],
  defaultSize: S2X1,
  icon: ShieldCheck,
  stencil: { kind: 'chart', useModel: useProofBackedFundsChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useProofBackedFundsExpanded },
});

export const AT_CLAWBACK_RISK_CARD: CardModule = buildDisbursementModule({
  key: 'at-clawback-risk',
  title: 'At clawback risk',
  group: 'grants',
  presets: [S1X1, S2X1],
  defaultSize: S1X1,
  icon: AlertTriangle,
  stencil: { kind: 'figure', useModel: useAtClawbackRiskFigure },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useAtClawbackRiskExpanded },
});

export const FUND_BURN_CARD: CardModule = buildDisbursementModule({
  key: 'fund-burn',
  title: 'Fund burn',
  group: 'grants',
  presets: [S1X1, S2X1],
  defaultSize: S1X1,
  icon: Flame,
  stencil: { kind: 'figure', useModel: useFundBurnFigure },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useFundBurnExpanded },
});

export const WAITING_ON_YOU_CARD: CardModule = buildDisbursementModule({
  key: 'waiting-on-you',
  title: 'Waiting on you',
  group: 'money-totals',
  presets: [S1X1, S2X1],
  defaultSize: S1X1,
  icon: UserCheck,
  stencil: { kind: 'figure', useModel: useWaitingOnYouFigure },
  expanded: { kind: 'action-queue', shape: 'compact', useModel: useWaitingOnYouExpanded },
});
