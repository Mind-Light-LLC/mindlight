/**
 * Expanded graph-explorer model hooks for Proof-Lock disbursement request cards:
 * - proof-backed-funds -> graph-explorer (gantt)
 * - fund-burn -> graph-explorer (area)
 */
import {
  clampStencilText,
  compactSlotMoney,
  type ExpandedStencilContext,
  type GraphExplorerModel,
} from '@features/widgets';
import { useDisbursementsData } from '../DisbursementsDataContext';

export function useProofBackedFundsExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const { state, errorMessage, model, openDrawdownModal } = useDisbursementsData();
  const summary = ctx.visibility === 'summary';
  const loading = state === 'loading';
  const error =
    state === 'error' ? (errorMessage ?? 'Restricted funds could not be loaded.') : undefined;

  if (!model || model.totalRestrictedFunds === 0) {
    return {
      loading,
      error,
      graph: null,
      callout: {
        eyebrow: 'Proof-backed funds',
        value: '0',
        note: 'No restricted assistance funds recorded yet.',
      },
      metrics: [],
      zeroLine: 'No restricted assistance funds recorded yet.',
    };
  }

  const funds = model.proofBackedFunds;
  const totalSpent =
    model.totalRestrictedSpentDollars ?? funds.reduce((sum, f) => sum + f.spentDollars, 0);
  const totalAward =
    model.totalRestrictedAwardDollars ?? funds.reduce((sum, f) => sum + f.awardDollars, 0);
  const avgProof =
    funds.length > 0
      ? Math.round(funds.reduce((sum, f) => sum + f.proofBackedPercent, 0) / funds.length)
      : 0;

  const tones = ['s1', 's2', 's3', 's4'] as const;
  const lanes = summary
    ? [
        {
          id: 'restricted-summary',
          label: 'Restricted funds',
          sublabel: `${model.totalRestrictedFunds} tracked`,
          startPct: 0,
          widthPct: Math.max(8, Math.min(100, avgProof)),
          tone: 's1' as const,
          amountLabel: compactSlotMoney(totalSpent, 'pill'),
          warn: avgProof < 80,
        },
      ]
    : funds.map((fund, i) => ({
        id: fund.fundId,
        label: clampStencilText(fund.fundName, 'rowTitle'),
        sublabel: `${fund.proofBackedPercent}% proof-backed`,
        startPct: 0,
        widthPct: Math.max(8, Math.min(100, fund.spentPercent)),
        tone: tones[i % tones.length],
        amountLabel: `${compactSlotMoney(fund.spentDollars, 'pill')} / ${compactSlotMoney(fund.awardDollars, 'pill')}`,
        warn: fund.proofBackedPercent < 80,
      }));

  return {
    loading,
    error,
    headline: `${model.totalRestrictedFunds} ${model.totalRestrictedFunds === 1 ? 'fund' : 'funds'}`,
    statusPill: `${avgProof}% proof-backed`,
    headerActions: summary
      ? undefined
      : [{ id: 'drawdown', label: 'Drawdown packet', tone: 'outline' }],
    graph:
      lanes.length > 0
        ? {
            kind: 'gantt',
            lanes,
            axis: ['0%', '50%', '100%'],
            todayPct: Math.max(0, Math.min(100, model.fundBurnPeriodPercent)),
          }
        : null,
    callout: {
      eyebrow: 'Proof coverage',
      value: `${avgProof}%`,
      note: 'Proof-backed spend is verified against approved receipts before funder reimbursement.',
    },
    metrics: [
      { label: 'Restricted funds', value: String(model.totalRestrictedFunds) },
      { label: 'Spent', value: compactSlotMoney(totalSpent, 'pill') },
      { label: 'Awarded', value: compactSlotMoney(totalAward, 'pill') },
    ],
    zeroLine: 'No restricted assistance funds recorded yet.',
    handlers: {
      onAction: ({ actionId }) => {
        if (ctx.readOnlyActor) return;
        if (actionId === 'drawdown') {
          ctx.collapse();
          openDrawdownModal();
        }
      },
    },
  };
}

export function useFundBurnExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const { state, errorMessage, model, openDrawdownModal } = useDisbursementsData();
  const summary = ctx.visibility === 'summary';
  const loading = state === 'loading';
  const error = state === 'error' ? (errorMessage ?? 'Fund burn could not be loaded.') : undefined;

  if (!model || model.totalRestrictedFunds === 0) {
    return {
      loading,
      error,
      graph: null,
      callout: {
        eyebrow: 'Fund burn',
        value: '0%',
        note: 'No restricted assistance funds recorded yet.',
      },
      metrics: [],
      zeroLine: 'No restricted assistance funds recorded yet.',
    };
  }

  const spent = Math.max(0, Math.min(100, model.fundBurnSpentPercent));
  const period = Math.max(0, Math.min(100, model.fundBurnPeriodPercent));
  const points = [0, Math.round(spent * 0.35), Math.round(spent * 0.7), spent];
  const paceDiff = spent - period;
  const paceLabel =
    paceDiff >= 5
      ? `${paceDiff}% ahead of pace`
      : paceDiff <= -5
        ? `${Math.abs(paceDiff)}% behind pace`
        : 'On pace';

  return {
    loading,
    error,
    headline: `${spent}% spent`,
    statusPill: paceLabel,
    headerActions: summary
      ? undefined
      : [{ id: 'drawdown', label: 'Drawdown packet', tone: 'outline' }],
    graph: {
      kind: 'area',
      points,
      axis: ['Start', 'Q1', 'Mid', 'Now'],
    },
    callout: {
      eyebrow: 'Grant burn pace',
      value: `${spent}%`,
      note: `${period}% of grant period passed · ${model.verifiedHouseholdsCount} ${model.verifiedHouseholdsCount === 1 ? 'household' : 'households'} verified.`,
    },
    metrics: [
      { label: 'Award spent', value: `${spent}%` },
      { label: 'Period elapsed', value: `${period}%` },
      { label: 'Verified households', value: String(model.verifiedHouseholdsCount) },
    ],
    zeroLine: 'No restricted assistance funds recorded yet.',
    handlers: {
      onAction: ({ actionId }) => {
        if (ctx.readOnlyActor) return;
        if (actionId === 'drawdown') {
          ctx.collapse();
          openDrawdownModal();
        }
      },
    },
  };
}
