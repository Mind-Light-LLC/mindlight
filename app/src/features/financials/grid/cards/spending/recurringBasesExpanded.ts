/**
 * Expanded graph-explorer models for `recurring-expenses` (area + battery) and
 * `allocation-bases` (donut). Reads live FinanceCardData and honors summary visibility.
 */
import { useState } from 'react';
import {
  clampStencilText,
  compactSlotMoney,
  type ExpandedStencilContext,
  type GraphExplorerModel,
} from '@features/widgets';
import { useFinanceCardData } from '../../financeCardData';
import type { FinancePeriod } from '../../financePeriod';
import { buildAllocationBasesFace, useAllocationBasesRead } from './allocationBasesCard';
import { buildRecurringExpensesFace, useRecurringExpensesRead } from './recurringExpensesCard';

const SIX_MONTH_AXIS = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6'] as const;

export function useRecurringExpensesExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useFinanceCardData();
  const [period, setPeriod] = useState<FinancePeriod>(data.period ?? 'month');
  const read = useRecurringExpensesRead(data);
  const monthlyFace = buildRecurringExpensesFace({ recurringExpenses: read, period: 'month' });
  const scaledFace = buildRecurringExpensesFace({ recurringExpenses: read, period });

  if (scaledFace.state === 'loading') {
    return {
      loading: true,
      graph: null,
      callout: { eyebrow: 'Recurring schedule', value: '$0', note: 'Loading recurring expenses.' },
      metrics: [],
      zeroLine: 'Loading recurring expenses.',
    };
  }
  if (scaledFace.state === 'error') {
    return {
      error: 'Recurring expenses could not be loaded.',
      graph: null,
      callout: {
        eyebrow: 'Recurring schedule',
        value: '$0',
        note: 'Recurring expenses could not be loaded.',
      },
      metrics: [],
      zeroLine: 'Recurring expenses could not be loaded.',
    };
  }
  if (scaledFace.state === 'empty' || scaledFace.total === null || monthlyFace.total === null) {
    return {
      graph: null,
      callout: {
        eyebrow: 'Recurring schedule',
        value: '$0',
        note: 'No active leases, utilities, or software schedules recorded yet.',
      },
      metrics: [],
      zeroLine: 'No recurring expenses are recorded yet.',
    };
  }

  const summary = ctx.visibility === 'summary';
  const monthlyTotal = monthlyFace.total;
  const annualTotal = Math.round(monthlyTotal * 12 * 100) / 100;
  const points = SIX_MONTH_AXIS.map((_, idx) => Math.round(monthlyTotal * (idx + 1)));
  const cashBalance = data.cash?.cashKnown ? Number(data.cash.bankBalance) || 0 : 0;
  const coverageMonths =
    cashBalance > 0 && monthlyTotal > 0
      ? Math.min(12, Math.max(1, Math.round(cashBalance / monthlyTotal)))
      : Math.min(12, scaledFace.count);
  const top = scaledFace.rows[0];

  return {
    headline: compactSlotMoney(scaledFace.total, 'header'),
    headlineDelta: scaledFace.unit,
    statusPill: clampStencilText(scaledFace.line, 'chip'),
    lens: {
      activeId: period,
      chips: [
        { id: 'month', label: 'Monthly' },
        { id: 'quarter', label: 'Quarterly' },
        { id: 'year', label: 'Annual' },
      ],
    },
    graph: {
      kind: 'area',
      points,
      axis: [...SIX_MONTH_AXIS],
      runwayMonths: coverageMonths,
      runwayLabel:
        cashBalance > 0 && monthlyTotal > 0
          ? `${coverageMonths} mo cash coverage`
          : `${scaledFace.count} active schedules`,
    },
    callout: {
      eyebrow: summary
        ? 'Fixed monthly commitment'
        : clampStencilText(top?.label ?? 'Top schedule', 'eyebrow'),
      value: compactSlotMoney(summary ? monthlyTotal : (top?.amount ?? scaledFace.total), 'header'),
      note: clampStencilText(
        summary
          ? `${scaledFace.count} active recurring schedules totaling ${compactSlotMoney(annualTotal, 'header')} per year.`
          : `${scaledFace.count} active schedules. Largest commitment is ${top?.sharePct ?? 100}% of top scale.`,
        'calloutNote',
      ),
    },
    metrics: [
      { label: 'Active schedules', value: String(scaledFace.count) },
      { label: 'Monthly fixed', value: compactSlotMoney(monthlyTotal, 'header') },
      { label: 'Annualized', value: compactSlotMoney(annualTotal, 'header') },
    ],
    zeroLine: 'No recurring expenses are recorded yet.',
    handlers: {
      onSelectChip: (ev) => {
        if (ev.groupId === 'lens') setPeriod(ev.chipId as FinancePeriod);
      },
    },
  };
}

export function useAllocationBasesExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useFinanceCardData();
  const read = useAllocationBasesRead(data);
  const face = buildAllocationBasesFace({ costAllocationBases: read });
  const [selectedBasisId, setSelectedBasisId] = useState<string | null>(null);

  if (face.state === 'loading') {
    return {
      loading: true,
      graph: null,
      callout: { eyebrow: 'Allocation recipe', value: '0%', note: 'Loading allocation bases.' },
      metrics: [],
      zeroLine: 'Loading allocation bases.',
    };
  }
  if (face.state === 'error') {
    return {
      error: 'Allocation bases could not be loaded.',
      graph: null,
      callout: {
        eyebrow: 'Allocation recipe',
        value: '0%',
        note: 'Allocation bases could not be loaded.',
      },
      metrics: [],
      zeroLine: 'Allocation bases could not be loaded.',
    };
  }
  if (face.state === 'empty' || !face.primary || face.rows.length === 0) {
    return {
      graph: null,
      callout: {
        eyebrow: 'Allocation recipe',
        value: '0%',
        note: 'No shared-cost allocation bases are recorded yet.',
      },
      metrics: [],
      zeroLine: 'No allocation bases are recorded yet.',
    };
  }

  const summary = ctx.visibility === 'summary';
  const active = (!summary && face.rows.find((row) => row.id === selectedBasisId)) || face.primary;
  const rawRow = read.rows.find((row) => row.id === active.id);
  const totalPct = active.programPct + active.managementPct + active.fundraisingPct;

  return {
    headline: `${face.count ?? face.rows.length} ${face.unit}`,
    statusPill: clampStencilText(totalPct === 100 ? 'Balanced 100%' : `${totalPct}% total`, 'chip'),
    lens: summary
      ? undefined
      : {
          activeId: active.id,
          chips: face.rows.slice(0, 4).map((row) => ({
            id: row.id,
            label: clampStencilText(row.name, 'chip'),
          })),
        },
    graph: {
      kind: 'donut',
      rings: [
        { label: 'Program', pct: active.programPct, valueLabel: `${active.programPct}%` },
        {
          label: 'Management & General',
          pct: active.managementPct,
          valueLabel: `${active.managementPct}%`,
        },
        {
          label: 'Fundraising',
          pct: active.fundraisingPct,
          valueLabel: `${active.fundraisingPct}%`,
        },
      ],
    },
    callout: {
      eyebrow: summary ? 'Primary functional split' : clampStencilText(active.name, 'eyebrow'),
      value: `${active.programPct}% program`,
      note: clampStencilText(
        summary
          ? `Shared overhead splits ${active.programPct}% program, ${active.managementPct}% M&G, ${active.fundraisingPct}% fundraising.`
          : [
              rawRow?.basis_type ? `Basis: ${rawRow.basis_type}` : null,
              rawRow?.effective_from ? `Effective ${rawRow.effective_from.slice(0, 10)}` : null,
              rawRow?.note?.trim() || null,
            ]
              .filter(Boolean)
              .join(' · ') || 'Active shared-cost recipe for rent, utilities, and overhead.',
        'calloutNote',
      ),
    },
    metrics: [
      { label: 'Program', value: `${active.programPct}%` },
      { label: 'Management & General', value: `${active.managementPct}%` },
      { label: 'Fundraising', value: `${active.fundraisingPct}%` },
    ],
    zeroLine: 'No allocation bases are recorded yet.',
    handlers: {
      onSelectChip: (ev) => {
        if (ev.groupId === 'lens') setSelectedBasisId(ev.chipId);
      },
    },
  };
}
