/**
 * Expanded stencil model hooks for the Today group (`today` action-queue and `lapsed`
 * graph-explorer pyramid). Both read live donor folds from `DonorPeople` / `DonorCardData`
 * and honor `ctx.visibility === 'summary'` so donor names never leak to summary viewers.
 */
import { useCallback, useMemo, useState } from 'react';
import { clampStencilText, compactSlotMoney, v8Usd } from '@features/widgets';
import type {
  ActionQueueModel,
  ExpandedAction,
  ExpandedActionEvent,
  ExpandedChipEvent,
  ExpandedStencilContext,
  GraphExplorerModel,
  V8PyramidTier,
} from '@features/widgets';
import type { AttentionDonor } from '../../../donor-attention/attentionSignals';
import {
  buildDonorLiveDraftPayload,
  pushDraftToSidePortal,
  type StewardshipNoteKind,
} from '../../../donor-attention/donorSidePortalBridge';
import { downloadCsv, exportFilename, lapsedCsv } from '../../../donor-reports/reportsExport';
import {
  buildLapsed,
  type LapsedDonor,
  type LapsedMode,
} from '../../../donor-reports/reportsSeries';
import { useDonorCardData } from '../../data/DonorCardData';
import { useDonorPeople, useDonorsPage } from '../../data/cardHost';

type TodayLens = 'all' | 'thank' | 'quiet' | 'rising';

const MAX_TODAY_ROWS = 40;

interface TodayRowItem {
  readonly id: string;
  readonly donor: AttentionDonor;
  readonly bucket: Exclude<TodayLens, 'all'>;
  readonly chip: string;
  readonly stewardshipKind: StewardshipNoteKind;
  readonly mode: 'note' | 'brief';
  readonly actionLabel: string;
}

function collectTodayRows(
  thankYousOpen: readonly AttentionDonor[],
  lapsing: readonly AttentionDonor[],
  rising: readonly AttentionDonor[],
): TodayRowItem[] {
  const seen = new Set<string>();
  const out: TodayRowItem[] = [];
  const push = (
    list: readonly AttentionDonor[],
    bucket: TodayRowItem['bucket'],
    chip: string,
    stewardshipKind: StewardshipNoteKind,
    mode: 'note' | 'brief',
    actionLabel: string,
  ) => {
    for (const donor of list) {
      const id = `${bucket}:${String(donor.id)}`;
      if (seen.has(String(donor.id))) continue;
      seen.add(String(donor.id));
      out.push({ id, donor, bucket, chip, stewardshipKind, mode, actionLabel });
    }
  };
  push(thankYousOpen, 'thank', 'To thank', 'thank_you', 'note', 'Draft thank-you');
  push(lapsing, 'quiet', 'Gone quiet', 'check_in', 'note', 'Draft check-in');
  push(rising, 'rising', 'Becoming major', 'check_in', 'brief', 'Open call brief');
  return out;
}

function rowSecondary(item: TodayRowItem): string {
  const d = item.donor.daysSinceLastGift;
  if (item.bucket === 'thank') {
    if (d == null) return 'Recent gift not yet thanked in Mind Light';
    return d === 0 ? 'Gave today, thank-you open' : `Gave ${d}d ago, thank-you open`;
  }
  if (item.bucket === 'quiet') {
    return d != null ? `Last gift ${d}d ago, past usual cadence` : 'Past usual giving cadence';
  }
  const gifts = item.donor.giftCount ?? 0;
  return item.donor.readiness?.reason ?? `${gifts} ${gifts === 1 ? 'gift' : 'gifts'} recorded`;
}

export function useTodayExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const { people } = useDonorPeople();
  const { importGiving, cardKeys } = useDonorsPage();
  const [lens, setLens] = useState<TodayLens>('all');

  const allItems = useMemo(
    () => collectTodayRows(people.thankYousOpen, people.lapsing, people.rising),
    [people.thankYousOpen, people.lapsing, people.rising],
  );

  const visibleItems = useMemo(
    () => (lens === 'all' ? allItems : allItems.filter((item) => item.bucket === lens)),
    [allItems, lens],
  );

  const onSelectChip = useCallback((ev: ExpandedChipEvent) => {
    if (ev.groupId !== 'lens') return;
    if (
      ev.chipId === 'all' ||
      ev.chipId === 'thank' ||
      ev.chipId === 'quiet' ||
      ev.chipId === 'rising'
    ) {
      setLens(ev.chipId);
    }
  }, []);

  const onAction = useCallback(
    (ev: ExpandedActionEvent) => {
      if (ev.actionId === 'import-giving') {
        importGiving?.();
        return;
      }
      if (ev.actionId === 'open-directory' && cardKeys.has('directory')) {
        ctx.open('directory');
        return;
      }
      if (ev.actionId === 'draft-note' && ev.itemId) {
        const match = allItems.find((item) => item.id === ev.itemId);
        if (!match) return;
        const payload = buildDonorLiveDraftPayload({
          donor: match.donor,
          mode: match.mode,
          stewardshipKind: match.stewardshipKind,
        });
        pushDraftToSidePortal(payload, { openPortal: true, closeModal: true });
        ctx.collapse();
      }
    },
    [allItems, cardKeys, ctx, importGiving],
  );

  const totalCount = allItems.length;
  const headerActions: ExpandedAction[] = [];
  if (importGiving) {
    headerActions.push({ id: 'import-giving', label: 'Import giving', tone: 'outline' });
  }
  if (cardKeys.has('directory')) {
    headerActions.push({ id: 'open-directory', label: 'Open directory', tone: 'quiet' });
  }

  const kpis = [
    { label: 'To thank', value: people.thankYousOpen.length.toLocaleString('en-US') },
    { label: 'Gone quiet', value: people.lapsing.length.toLocaleString('en-US') },
    { label: 'Becoming major', value: people.rising.length.toLocaleString('en-US') },
    {
      label: 'Gifts this week',
      value: people.week.gifts > 0 ? compactSlotMoney(people.week.amount, 'pill') : '$0',
      delta: `${people.week.gifts} ${people.week.gifts === 1 ? 'gift' : 'gifts'}`,
    },
  ];

  const rows =
    ctx.visibility === 'summary'
      ? []
      : visibleItems.slice(0, MAX_TODAY_ROWS).map((item) => ({
          id: item.id,
          primary: clampStencilText(item.donor.name?.trim() || 'Anonymous', 'rowTitle'),
          secondary: clampStencilText(rowSecondary(item), 'rowTitle'),
          chip: clampStencilText(item.chip, 'chip'),
          amount: compactSlotMoney(item.donor.totalGiven ?? 0, 'pill'),
          amountSub: `${item.donor.giftCount ?? 0} ${(item.donor.giftCount ?? 0) === 1 ? 'gift' : 'gifts'}`,
          actions: [
            {
              id: 'draft-note',
              label: clampStencilText(item.actionLabel, 'cta'),
              tone: 'primary' as const,
            },
          ],
        }));

  return {
    headline: `${totalCount.toLocaleString('en-US')} ${totalCount === 1 ? 'person' : 'people'}`,
    statusPill:
      people.thankYousOpen.length > 0
        ? clampStencilText(`${people.thankYousOpen.length} to thank`, 'chip')
        : 'All caught up',
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: `All (${totalCount})` },
        { id: 'thank', label: `To thank (${people.thankYousOpen.length})` },
        { id: 'quiet', label: `Quiet (${people.lapsing.length})` },
        { id: 'rising', label: `Rising (${people.rising.length})` },
      ],
    },
    headerActions,
    handlers: { onSelectChip, onAction },
    loading: people.loading && people.donors.length === 0,
    error: people.error ?? undefined,
    kpis,
    rows,
    zeroLine:
      ctx.visibility === 'summary'
        ? `${totalCount.toLocaleString('en-US')} donors need stewardship today. Full donor names are hidden in summary view.`
        : 'Nobody is waiting on a stewardship note today.',
  };
}

interface PyramidBand {
  readonly id: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
}

const LAPSED_BANDS: readonly PyramidBand[] = [
  { id: 'major', label: '$1,000+', min: 1000, max: Number.POSITIVE_INFINITY },
  { id: 'mid', label: '$250-$999', min: 250, max: 1000 },
  { id: 'core', label: '$100-$249', min: 100, max: 250 },
  { id: 'entry', label: 'Under $100', min: 0, max: 100 },
];

function buildLapsedPyramid(rows: readonly LapsedDonor[], priorYear: number): V8PyramidTier[] {
  const grouped = LAPSED_BANDS.map((band) => {
    const matching = rows.filter((r) => r.lifetimeTotal >= band.min && r.lifetimeTotal < band.max);
    const total = matching.reduce((sum, r) => sum + r.lifetimeTotal, 0);
    return { band, count: matching.length, total };
  });
  const maxCount = Math.max(1, ...grouped.map((g) => g.count));
  return grouped.map((g) => ({
    id: g.band.id,
    tier: g.band.label,
    widthPct: g.count === 0 ? 12 : Math.max(18, Math.round((g.count / maxCount) * 100)),
    giftsLabel: `${g.count} ${g.count === 1 ? 'donor' : 'donors'}`,
    amountLabel: compactSlotMoney(g.total, 'pill'),
    status: `${priorYear} total`,
    active: g.count > 0,
  }));
}

export function useLapsedExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const { giving, asOf } = useDonorCardData();
  const [mode, setMode] = useState<LapsedMode>('lybunt');

  const rows = useMemo(
    () =>
      mode === 'lybunt' ? giving.lybunt : buildLapsed(giving.set.donors, giving.year, 'sybunt'),
    [giving.lybunt, giving.set.donors, giving.year, mode],
  );

  const priorTotal = useMemo(() => rows.reduce((sum, r) => sum + r.lifetimeTotal, 0), [rows]);
  const tiers = useMemo(() => buildLapsedPyramid(rows, giving.year - 1), [rows, giving.year]);

  const onSelectChip = useCallback((ev: ExpandedChipEvent) => {
    if (ev.groupId !== 'lens') return;
    if (ev.chipId === 'lybunt' || ev.chipId === 'sybunt') setMode(ev.chipId);
  }, []);

  const onAction = useCallback(
    (ev: ExpandedActionEvent) => {
      if (ev.actionId === 'export-csv' && rows.length > 0) {
        downloadCsv(exportFilename(`lapsed-${mode}`, giving.year, asOf), lapsedCsv(rows));
      }
      if (ev.actionId === 'open-retention') {
        ctx.open('retention');
      }
    },
    [asOf, ctx, giving.year, mode, rows],
  );

  const headerActions: ExpandedAction[] = [
    { id: 'open-retention', label: 'View retention', tone: 'quiet' },
  ];
  if (ctx.visibility === 'full' && rows.length > 0) {
    headerActions.unshift({ id: 'export-csv', label: 'Export CSV', tone: 'outline' });
  }

  return {
    headline: `${rows.length.toLocaleString('en-US')} ${rows.length === 1 ? 'donor' : 'donors'}`,
    statusPill:
      mode === 'lybunt' ? `Gave in ${giving.year - 1}` : `Prior years, not ${giving.year}`,
    lens: {
      activeId: mode,
      chips: [
        { id: 'lybunt', label: `LYBUNT (${giving.lybunt.length})` },
        { id: 'sybunt', label: 'SYBUNT (all prior)' },
      ],
    },
    headerActions,
    handlers: { onSelectChip, onAction },
    graph: rows.length > 0 ? { kind: 'pyramid', tiers } : null,
    callout: {
      eyebrow: mode === 'lybunt' ? `Prior-year total (${giving.year - 1})` : 'Historical total',
      value: v8Usd(priorTotal),
      note: clampStencilText(
        rows.length > 0
          ? `${rows.length} donors have not given yet in ${giving.year}. Prior-year giving is grouped by tier.`
          : `Every ${giving.year - 1} donor has already given again in ${giving.year}.`,
        'calloutNote',
      ),
    },
    metrics: [
      { label: 'Not back yet', value: rows.length.toLocaleString('en-US') },
      { label: 'Prior giving', value: compactSlotMoney(priorTotal, 'pill') },
      {
        label: 'Major ($1K+)',
        value: rows.filter((r) => r.lifetimeTotal >= 1000).length.toLocaleString('en-US'),
      },
    ],
    zeroLine: `No lapsed donors for ${giving.year}.`,
  };
}
