/**
 * Expanded stencil model hooks for the Giving group (`giving`, `retention`, `gift-sizes`,
 * `reports`, `statements`). All five read `useDonorCardData()` and preserve IRS Sec. 170
 * full-amount disclosure (never asserting tax deductibility).
 */
import { useCallback, useMemo, useState } from 'react';
import { clampStencilText, compactSlotMoney, v8Usd } from '@features/widgets';
import type {
  ExpandedAction,
  ExpandedActionEvent,
  ExpandedChipEvent,
  ExpandedStencilContext,
  GraphExplorerModel,
  V8BarData,
} from '@features/widgets';
import { downloadCsv, exportFilename, ytdGiftsCsv } from '../../../donor-reports/reportsExport';
import { formatMoney } from '../../../donor-reports/reportsModel';
import { useDonorCardData } from '../../data/DonorCardData';
import { givingChartModel, plural } from './faces';
import { GIFT_SIZE_LABELS } from './giftSizes';
import { buildGiftSizeTiers, buildYtdGiftLedger, summarizeYtdGiving } from './givingLedgerModel';

export { useReportsExpanded, useStatementsExpanded } from './expandedReports';

export function useGivingExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const { giving, asOf } = useDonorCardData();
  const [lens, setLens] = useState<'monthly' | 'cumulative'>('monthly');

  const summary = useMemo(() => summarizeYtdGiving(giving, asOf), [giving, asOf]);
  const chart = useMemo(() => givingChartModel(giving, asOf), [giving, asOf]);
  const ledger = useMemo(() => buildYtdGiftLedger(giving), [giving]);

  const graphData = useMemo<V8BarData | null>(() => {
    if (chart.plot.variant !== 'bars') return null;
    const baseCols = chart.plot.columns;
    const ax = baseCols.map((col) => col.label);
    const slots = chart.plot.slots ?? baseCols.length;
    const channels = chart.plot.series;
    if (lens === 'monthly') {
      return {
        cols: baseCols.map((col) => col.values),
        slots,
        ax,
        channels,
      };
    }
    let runCur = 0;
    const cols = baseCols.map((col) => {
      runCur += col.values.reduce((s, v) => s + v, 0);
      return [runCur];
    });
    return { cols, slots, ax, channels };
  }, [chart.plot, lens]);

  const onSelectChip = useCallback((ev: ExpandedChipEvent) => {
    if (ev.groupId !== 'lens') return;
    if (ev.chipId === 'monthly' || ev.chipId === 'cumulative') setLens(ev.chipId);
  }, []);

  const onAction = useCallback(
    (ev: ExpandedActionEvent) => {
      if (ev.actionId === 'export-ytd' && ledger.length > 0) {
        const csv = ytdGiftsCsv(
          ledger.map((row) => ({
            date: row.date,
            donorName: row.donorName,
            donorEmail: row.donorEmail,
            amount: row.amount,
            designation: row.designation,
            donorYtdTotal: row.donorYtdTotal,
          })),
        );
        downloadCsv(exportFilename('ytd-giving', giving.year, asOf), csv);
      }
      if (ev.actionId === 'open-gift-sizes') ctx.open('gift-sizes');
    },
    [asOf, ctx, giving.year, ledger],
  );

  const headerActions: ExpandedAction[] = [
    { id: 'open-gift-sizes', label: 'Gift sizes', tone: 'quiet' },
  ];
  if (ctx.visibility === 'full' && ledger.length > 0) {
    headerActions.unshift({ id: 'export-ytd', label: 'Export YTD CSV', tone: 'outline' });
  }

  const deltaPct =
    summary.priorYearTotal != null && summary.priorYearTotal > 0
      ? ((summary.raised - summary.priorYearTotal) / summary.priorYearTotal) * 100
      : null;

  return {
    headline: v8Usd(summary.raised),
    headlineDelta:
      deltaPct != null
        ? `${deltaPct >= 0 ? '+' : ''}${Math.round(deltaPct)}% vs ${giving.year - 1}`
        : undefined,
    statusPill: `${summary.giftCount.toLocaleString('en-US')} ${plural(summary.giftCount, 'gift')}`,
    lens: {
      activeId: lens,
      chips: [
        { id: 'monthly', label: 'Monthly' },
        { id: 'cumulative', label: 'Cumulative YTD' },
      ],
    },
    headerActions,
    handlers: { onSelectChip, onAction },
    graph: graphData && summary.giftCount > 0 ? { kind: 'bars', data: graphData } : null,
    callout: {
      eyebrow: `${giving.year} year to date`,
      value: v8Usd(summary.raised),
      note: clampStencilText(
        summary.giftCount > 0
          ? `${summary.donorCount} donors gave ${summary.giftCount} gifts. Average gift ${summary.averageGift != null ? formatMoney(summary.averageGift) : '$0'}.`
          : `No completed gifts recorded in ${giving.year} yet.`,
        'calloutNote',
      ),
    },
    metrics: [
      { label: 'Donors', value: summary.donorCount.toLocaleString('en-US') },
      { label: 'Gifts', value: summary.giftCount.toLocaleString('en-US') },
      {
        label: 'Average gift',
        value: summary.averageGift != null ? compactSlotMoney(summary.averageGift, 'pill') : '$0',
      },
      {
        label: `${giving.year - 1} total`,
        value:
          summary.priorYearTotal != null ? compactSlotMoney(summary.priorYearTotal, 'pill') : '$0',
      },
    ],
    zeroLine: `No completed gifts are recorded in ${giving.year} yet.`,
  };
}

export function useRetentionExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const { giving } = useDonorCardData();
  const [lens, setLens] = useState<'completed' | 'all'>('completed');

  const completed = useMemo(
    () => giving.retention.years.filter((y) => y.retentionRate !== null && !y.partialYear),
    [giving.retention.years],
  );
  const shown = lens === 'completed' ? completed : giving.retention.years;
  const latest = completed[0];
  const latestPct = Math.round((latest?.retentionRate ?? 0) * 100);

  const rings = useMemo(
    () =>
      shown.slice(0, 3).map((row) => ({
        label: String(row.year),
        pct: Math.round((row.retentionRate ?? 0) * 100),
        valueLabel: `${Math.round((row.retentionRate ?? 0) * 100)}%`,
        ofLabel: `${row.retained} of ${row.priorYearDonors} donors`,
      })),
    [shown],
  );

  const onSelectChip = useCallback((ev: ExpandedChipEvent) => {
    if (ev.groupId !== 'lens') return;
    if (ev.chipId === 'completed' || ev.chipId === 'all') setLens(ev.chipId);
  }, []);

  const onAction = useCallback(
    (ev: ExpandedActionEvent) => {
      if (ev.actionId === 'open-lapsed') ctx.open('lapsed');
    },
    [ctx],
  );

  return {
    headline: latest ? `${latestPct}%` : '0%',
    statusPill: latest ? `${latest.year} completed` : 'Needs 2 years',
    lens: {
      activeId: lens,
      chips: [
        { id: 'completed', label: 'Completed years' },
        { id: 'all', label: 'Include current year' },
      ],
    },
    headerActions: [{ id: 'open-lapsed', label: 'Not back this year', tone: 'outline' }],
    handlers: { onSelectChip, onAction },
    graph: rings.length > 0 ? { kind: 'donut', rings, pace: 45 } : null,
    callout: {
      eyebrow: latest ? `${latest.year} donor retention` : 'Retention history',
      value: latest ? `${latestPct}%` : 'No prior year',
      note: clampStencilText(
        latest
          ? `${latest.retained} of ${latest.priorYearDonors} donors from ${latest.year - 1} gave again in ${latest.year}.`
          : 'Retention requires gifts across at least two calendar years.',
        'calloutNote',
      ),
    },
    metrics: [
      { label: 'Years tracked', value: giving.retention.years.length.toLocaleString('en-US') },
      { label: 'Retained', value: (latest?.retained ?? 0).toLocaleString('en-US') },
      { label: 'LYBUNT', value: giving.lybunt.length.toLocaleString('en-US') },
    ],
    zeroLine: 'At least two calendar years of gifts are needed to compute retention.',
  };
}

export function useGiftSizesExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const { giving } = useDonorCardData();
  const [lens, setLens] = useState<'count' | 'dollars'>('count');
  const tiers = useMemo(() => buildGiftSizeTiers(giving), [giving]);

  const totalGifts = tiers.reduce((sum, t) => sum + t.giftCount, 0);
  const totalDollars = tiers.reduce((sum, t) => sum + t.totalAmount, 0);

  const graphData: V8BarData = useMemo(
    () => ({
      cols: tiers.map((tier) => [lens === 'count' ? tier.giftCount : Math.round(tier.totalAmount)]),
      slots: tiers.length,
      ax: tiers.map((tier, idx) => GIFT_SIZE_LABELS[idx] ?? tier.label),
      channels: [lens === 'count' ? 'Gifts' : 'Dollars'],
    }),
    [lens, tiers],
  );

  const onSelectChip = useCallback((ev: ExpandedChipEvent) => {
    if (ev.groupId !== 'lens') return;
    if (ev.chipId === 'count' || ev.chipId === 'dollars') setLens(ev.chipId);
  }, []);

  const onAction = useCallback(
    (ev: ExpandedActionEvent) => {
      if (ev.actionId === 'open-giving') ctx.open('giving');
    },
    [ctx],
  );

  return {
    headline:
      lens === 'count' ? `${totalGifts.toLocaleString('en-US')} gifts` : v8Usd(totalDollars),
    statusPill: `${giving.year} bands`,
    lens: {
      activeId: lens,
      chips: [
        { id: 'count', label: 'By gift count' },
        { id: 'dollars', label: 'By dollars' },
      ],
    },
    headerActions: [{ id: 'open-giving', label: 'Giving this year', tone: 'quiet' }],
    handlers: { onSelectChip, onAction },
    graph: totalGifts > 0 ? { kind: 'bars', data: graphData } : null,
    callout: {
      eyebrow: `${giving.year} gift distribution`,
      value: v8Usd(totalDollars),
      note: clampStencilText(
        totalGifts > 0
          ? `${tiers[2]?.giftCount ?? 0} major gifts ($1,000+), ${tiers[1]?.giftCount ?? 0} mid-tier ($100-$999), and ${tiers[0]?.giftCount ?? 0} under $100.`
          : `No completed gifts recorded in ${giving.year} yet.`,
        'calloutNote',
      ),
    },
    metrics: tiers.map((t) => ({
      label: t.label,
      value: lens === 'count' ? `${t.giftCount} gifts` : compactSlotMoney(t.totalAmount, 'pill'),
      delta: `${t.donors.length} ${plural(t.donors.length, 'donor')}`,
    })),
    zeroLine: `No gifts are recorded in ${giving.year} yet.`,
  };
}
