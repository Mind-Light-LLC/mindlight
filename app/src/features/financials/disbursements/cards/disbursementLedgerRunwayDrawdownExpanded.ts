/**
 * Expanded runway and drawdown model hooks for Proof-Lock disbursement ledger cards:
 * - disbursement-runway -> graph-explorer (area, battery-style runway)
 * - next-drawdown -> creator-studio
 */
import { useState } from 'react';
import {
  compactSlotMoney,
  type CreatorStudioModel,
  type ExpandedStencilContext,
  type GraphExplorerModel,
} from '@features/widgets';
import { useDisbursementsData } from '../DisbursementsDataContext';
import { UNRESTRICTED_RUNWAY_NOTE } from '../disbursementsGuards';

export function useDisbursementRunwayExpanded(_ctx: ExpandedStencilContext): GraphExplorerModel {
  const { state, errorMessage, model } = useDisbursementsData();
  const loading = state === 'loading';
  const error = state === 'error' ? (errorMessage ?? 'Runway could not be loaded.') : undefined;

  if (!model) {
    return {
      loading,
      error,
      graph: null,
      callout: {
        eyebrow: 'Unrestricted runway',
        value: 'Unknown',
        note: `${UNRESTRICTED_RUNWAY_NOTE}. Client assistance grants remain ring-fenced inside restricted funds.`,
      },
      metrics: [],
      zeroLine: 'Unrestricted cash not yet recorded. Restricted funds not counted.',
    };
  }

  const months = model.runwayMonths;
  const cash = model.runwayUnrestrictedDollars;
  const hasCash = months !== null || cash !== null;
  const headline =
    months !== null
      ? `${months.toFixed(1)} months`
      : cash !== null
        ? compactSlotMoney(cash, 'header')
        : 'Unknown';

  const baseCash = cash ?? (months !== null ? months * 10000 : 0);
  const points =
    months !== null && months > 0
      ? [
          Math.round(baseCash),
          Math.round(baseCash * Math.max(0, 1 - 2 / Math.max(months, 2))),
          Math.round(baseCash * Math.max(0, 1 - 4 / Math.max(months, 4))),
          Math.round(baseCash * Math.max(0, 1 - 6 / Math.max(months, 6))),
        ]
      : [Math.round(baseCash), Math.round(baseCash), Math.round(baseCash)];

  return {
    loading,
    error,
    headline,
    statusPill: months !== null ? (months >= 3 ? 'Healthy' : 'Low runway') : 'Not recorded',
    graph: hasCash
      ? {
          kind: 'area',
          points,
          axis: ['Now', '+2m', '+4m', '+6m'],
          runwayMonths: months ?? 0,
          runwayLabel: 'Unrestricted runway',
        }
      : null,
    callout: {
      eyebrow: 'Unrestricted cash',
      value: headline,
      note: `${UNRESTRICTED_RUNWAY_NOTE}. Client assistance grants remain ring-fenced inside restricted funds.`,
    },
    metrics: [
      { label: 'Runway', value: months !== null ? `${months.toFixed(1)} mo` : 'Unknown' },
      {
        label: 'Unrestricted cash',
        value: cash !== null ? compactSlotMoney(cash, 'pill') : 'Not recorded',
      },
      { label: 'Restricted funds', value: 'Excluded' },
    ],
    zeroLine: 'Unrestricted cash not yet recorded. Restricted funds not counted.',
  };
}

export function useNextDrawdownExpanded(ctx: ExpandedStencilContext): CreatorStudioModel {
  const { state, errorMessage, model, openDrawdownModal } = useDisbursementsData();
  const [scopeId, setScopeId] = useState<'all' | 'hashes'>('all');
  const [formatId, setFormatId] = useState<'packet' | 'audit'>('packet');
  const summary = ctx.visibility === 'summary';
  const loading = state === 'loading';
  const error =
    state === 'error' ? (errorMessage ?? 'Drawdown packet could not be loaded.') : undefined;

  if (!model || (model.nextDrawdownDollars === 0 && model.nextDrawdownReceiptCount === 0)) {
    return {
      loading,
      error,
      fields: [],
      preview: {
        tag: 'Drawdown packet',
        title: '$0 ready for drawdown',
        subtitle: 'Receipt-backed funder drawdowns appear once payments are approved.',
        facts: [],
      },
      actions: [],
      zeroLine: 'Receipt-backed funder drawdowns appear once payments are approved.',
    };
  }

  const dollars = model.nextDrawdownDollars;
  const receipts = model.nextDrawdownReceiptCount;
  const excluded = model.nextDrawdownExcludedCount;
  const hashes = model.nextDrawdownHashes;
  const hashPreview =
    !summary && scopeId === 'hashes' && hashes.length > 0
      ? hashes[0].length > 18
        ? `${hashes[0].slice(0, 10)}...${hashes[0].slice(-6)}`
        : hashes[0]
      : `${hashes.length} approved`;

  return {
    loading,
    error,
    headline: compactSlotMoney(dollars, 'header'),
    statusPill: `${receipts} ${receipts === 1 ? 'receipt' : 'receipts'}`,
    fields: [
      {
        id: 'scope',
        label: 'Receipt scope',
        options: [
          { id: 'all', label: 'Approved totals' },
          ...(summary ? [] : [{ id: 'hashes', label: 'Receipt hashes' }]),
        ],
        activeId: summary ? 'all' : scopeId,
      },
      {
        id: 'format',
        label: 'Bundle format',
        options: [
          { id: 'packet', label: 'Funder packet' },
          { id: 'audit', label: 'Audit bundle' },
        ],
        activeId: formatId,
      },
    ],
    preview: {
      tag: formatId === 'audit' ? 'Audit inspector bundle' : 'Funder drawdown packet',
      title: `${compactSlotMoney(dollars, 'header')} ready for drawdown`,
      subtitle: `Due ${model.nextDrawdownDueLabel} · ${receipts} approved ${receipts === 1 ? 'receipt' : 'receipts'}`,
      facts: [
        { label: 'Reimbursement total', value: compactSlotMoney(dollars, 'pill') },
        { label: 'Approved receipts', value: String(receipts) },
        { label: 'Excluded unbacked', value: String(excluded) },
        { label: 'Receipt hashes', value: hashPreview },
      ],
    },
    actions: summary ? [] : [{ id: 'open-packet', label: 'Open drawdown packet', tone: 'primary' }],
    zeroLine: 'Receipt-backed funder drawdowns appear once payments are approved.',
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'scope' && (chipId === 'all' || chipId === 'hashes')) setScopeId(chipId);
        if (groupId === 'format' && (chipId === 'packet' || chipId === 'audit')) {
          setFormatId(chipId);
        }
      },
      onAction: ({ actionId }) => {
        if (ctx.readOnlyActor) return;
        if (actionId === 'open-packet') {
          ctx.collapse();
          openDrawdownModal();
        }
      },
    },
  };
}
