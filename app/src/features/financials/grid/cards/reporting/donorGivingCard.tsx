/**
 * Donor giving (`donor-giving`), a gallery card fixed at 1x1 in the Donor names group
 * (`donor-detail`, access.md), opening a `graph-explorer` (stacked bars) expanded stencil.
 */
import { useState } from 'react';
import { HeartHandshake } from 'lucide-react';
import {
  clampStencilText,
  compactSlotMoney,
  type CardState,
  type ExpandedStencilContext,
  type FigureModel,
  type GraphExplorerModel,
  type StencilView,
} from '@features/widgets';
import {
  buildDonorRelationsReport,
  countsAsGift,
  giftDay,
  taxYears,
  type DonorGiftLike,
} from '../../../tabs/reporting/donor-relations/donorRelationsModel';
import { useFinanceCardData } from '../../financeCardData';
import type { FaceState, FinanceCardData, FinanceCardModule } from '../../financeCardData';
import { doorAction, openDoor } from '../page/financeExpanded';
import { financeDoor, financeViewOnly, usd } from '../page/runwayCard';
import { defineReportingCard, faceCardState } from './boardPacketCard';

export type DonorGivingInput = Pick<FinanceCardData, 'readiness' | 'readFailures' | 'donations'>;
export interface DonorGivingFace {
  state: FaceState;
  totalReceived: number | null;
  yearLabel: string;
  line: string;
  note: string | null;
}

const NONE = { totalReceived: null, note: null };
const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'] as const;
const MAJOR_GIFT_THRESHOLD = 1000;

export function buildDonorGivingFace(input: DonorGivingInput, asOf = new Date()): DonorGivingFace {
  const year = asOf.getUTCFullYear();
  const yearLabel = String(year);
  const ready = input.readiness?.state ?? 'loading';
  const hasError = ready === 'error' || Boolean(input.readFailures?.revenueMix);
  if (hasError) {
    return { ...NONE, state: 'error', yearLabel, line: 'Donor giving could not be loaded.' };
  }
  if (ready !== 'ready')
    return { ...NONE, state: 'loading', yearLabel, line: 'Loading donor giving.' };

  const donations = (input.donations ?? []) as readonly DonorGiftLike[];
  if (!donations.some(countsAsGift)) {
    return { ...NONE, state: 'empty', yearLabel, line: 'No completed gifts are recorded yet.' };
  }

  const r = buildDonorRelationsReport({ year, donations });
  const u = r.undatedGifts;
  const note = u > 0 ? `${u} ${u === 1 ? 'gift has' : 'gifts have'} no date recorded.` : null;
  if (r.giftCount === 0) {
    const line = `No dated gifts in ${r.period.label}. Earlier years can still be prepared.`;
    return { state: 'ready', totalReceived: 0, yearLabel: r.period.label, line, note };
  }

  const donors = `${r.donorCount} ${r.donorCount === 1 ? 'donor' : 'donors'}`;
  const gifts = `${r.giftCount} ${r.giftCount === 1 ? 'gift' : 'gifts'}`;
  const line = `from ${donors} across ${gifts}`;
  return { state: 'ready', totalReceived: r.totalReceived, yearLabel: r.period.label, line, note };
}

function buildQuarterlyGiftBars(
  donations: readonly DonorGiftLike[],
  year: number,
): readonly (readonly [number, number])[] {
  const cols: [number, number][] = [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  const prefix = `${year}-`;
  for (const gift of donations) {
    if (!countsAsGift(gift)) continue;
    const day = giftDay(gift);
    if (!day || !day.startsWith(prefix)) continue;
    const month = Number(day.slice(5, 7));
    if (!Number.isInteger(month) || month < 1 || month > 12) continue;
    const q = Math.floor((month - 1) / 3);
    const amount = Number(gift.amount ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const bucket = cols[q];
    if (!bucket) continue;
    if (amount >= MAJOR_GIFT_THRESHOLD) bucket[0] += amount;
    else bucket[1] += amount;
  }
  return cols;
}

function useDonorGivingFigure(view: StencilView): FigureModel {
  const face = buildDonorGivingFace(useFinanceCardData());
  if (face.state !== 'ready' || face.totalReceived === null) {
    return {
      value: { display: '$0', zero: true, unit: `in ${face.yearLabel}` },
      line: face.line,
    };
  }
  const summary = view.visibility === 'summary';
  const status: FigureModel['status'] =
    face.note && !summary
      ? { label: 'Undated gifts', tone: 'warn' }
      : face.totalReceived === 0
        ? { label: 'Quiet year', tone: 'quiet' }
        : undefined;
  return {
    value: {
      display: usd(face.totalReceived),
      zero: face.totalReceived === 0,
      unit: `in ${face.yearLabel}`,
    },
    status,
    line: summary ? face.line : [face.line, face.note].filter(Boolean).join(' '),
  };
}

function useDonorGivingState(): CardState {
  const d = useFinanceCardData();
  const face = buildDonorGivingFace(d);
  return faceCardState(
    face,
    () => void d.readiness?.retry(),
    financeDoor('No completed gifts yet', face.line, 'Record a gift', 'donors'),
  );
}

function useDonorGivingExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useFinanceCardData();
  const asOf = new Date();
  const years = taxYears(asOf, 3);
  const [selectedYear, setSelectedYear] = useState<string>(String(asOf.getUTCFullYear()));
  const face = buildDonorGivingFace(data, asOf);

  const isSummary = ctx.visibility === 'summary';
  if (face.state === 'loading') {
    return {
      loading: true,
      graph: null,
      callout: { eyebrow: 'Donor giving', value: '$0', note: face.line },
      metrics: [],
      zeroLine: face.line,
    };
  }
  if (face.state === 'error' || face.state === 'empty') {
    return {
      error: face.state === 'error' ? face.line : undefined,
      graph: null,
      callout: { eyebrow: 'Donor giving', value: '$0', note: face.line },
      metrics: [],
      headerActions:
        face.state === 'empty' && !isSummary && data.canOpenDonors
          ? [doorAction('tab:donors', 'Open Donors')]
          : undefined,
      handlers: {
        onAction: ({ actionId }) => openDoor(actionId, ctx, data),
      },
      zeroLine: face.line,
    };
  }

  const yearNum = Number(selectedYear) || asOf.getUTCFullYear();
  const donations = (data.donations ?? []) as readonly DonorGiftLike[];
  const report = buildDonorRelationsReport({ year: yearNum, donations });
  const cols = buildQuarterlyGiftBars(donations, yearNum);
  const avgGift = report.giftCount > 0 ? report.totalReceived / report.giftCount : 0;
  const noteText = isSummary
    ? `${report.giftCount} ${report.giftCount === 1 ? 'gift' : 'gifts'} across ${report.donorCount} ${report.donorCount === 1 ? 'donor' : 'donors'}. Totals only.`
    : [
        `${report.donorCount} ${report.donorCount === 1 ? 'donor' : 'donors'} across ${report.giftCount} ${report.giftCount === 1 ? 'gift' : 'gifts'}.`,
        report.undatedGifts > 0 ? `${report.undatedGifts} undated.` : null,
      ]
        .filter(Boolean)
        .join(' ');

  return {
    headline: compactSlotMoney(report.totalReceived, 'header'),
    statusPill: report.period.label,
    lens: {
      chips: years.map((y) => ({ id: String(y.year), label: y.label })),
      activeId: String(yearNum),
    },
    graph: {
      kind: 'bars',
      data: {
        cols,
        slots: 4,
        ax: QUARTERS,
        channels: ['Major ($1k+)', 'Standard'],
      },
      channels: ['Major ($1k+)', 'Standard'],
    },
    callout: {
      eyebrow: clampStencilText(`Giving · ${report.period.label}`, 'eyebrow'),
      value: compactSlotMoney(report.totalReceived, 'header'),
      note: clampStencilText(noteText, 'calloutNote'),
    },
    metrics: [
      { label: 'Total received', value: compactSlotMoney(report.totalReceived, 'header') },
      { label: 'Donors', value: String(report.donorCount) },
      { label: 'Gifts', value: String(report.giftCount) },
      { label: 'Avg gift', value: compactSlotMoney(avgGift, 'pill') },
    ],
    headerActions: [
      doorAction('card:income', 'Money in'),
      ...(!isSummary && data.canOpenDonors ? [doorAction('tab:donors', 'Open Donors')] : []),
      ...(!isSummary ? [doorAction('brief:donor-giving', 'Giving brief')] : []),
    ],
    handlers: {
      onSelectChip: (ev) => {
        if (ev.groupId === 'lens') setSelectedYear(ev.chipId);
      },
      onAction: ({ actionId }) => openDoor(actionId, ctx, data),
    },
    zeroLine: face.line,
  };
}

export const donorGivingCard: FinanceCardModule = {
  card: defineReportingCard('donor-giving', 'Donor giving', 'donor-detail'),
  icon: HeartHandshake,
  popup: {
    size: 'lg',
    sentence: 'One calendar year of recorded gifts by donor, prepared for the Studio.',
    source: 'From recorded donations. Email addresses are never printed on the report.',
  },
  useCardState: useDonorGivingState,
  stencil: { kind: 'figure', useModel: useDonorGivingFigure },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useDonorGivingExpanded },
  viewOnly: financeViewOnly,
  reads: [],
};
