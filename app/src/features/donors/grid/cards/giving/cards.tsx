/**
 * The giving cards (pages.md, Donors; maps/donors.md): Giving this year, Who came back and
 * Gift sizes on the page, Reports and Year-end statements in the gallery. Each declares a
 * closed stencil (`chart` or `figure`) and an expanded stencil (`graph-explorer` or
 * `media-gallery`). Giving totals sit in `money-totals`; the rest sit in `donor-detail`.
 */
import { Coins, FileChartColumn, HandCoins, Repeat, ScrollText } from 'lucide-react';
import { cardSize as s, defineCard, emptyCardState, tabDoor, v8Usd } from '@features/widgets';
import type {
  CardModule,
  CardSizeClass,
  CardState,
  ChartModel,
  FigureModel,
  StencilView,
} from '@features/widgets';
import { useDonorCardData } from '../../data/DonorCardData';
import type { CardGiving } from '../../data/DonorCardData';
import { useDonorsPage } from '../../data/cardHost';
import {
  useGiftSizesExpanded,
  useGivingExpanded,
  useReportsExpanded,
  useRetentionExpanded,
  useStatementsExpanded,
} from './expanded';
import {
  THIS_YEAR,
  givingChartModel,
  givingFace,
  plural,
  reportsFace,
  retentionFace,
  shortRead,
  statementsFace,
} from './faces';
import type { GivingFace } from './faces';
import { countBySize, giftSizesFace } from './giftSizes';

/** A face model: the giving fold drawn at a size, dated by the provider's clock. */
type FaceOf = (giving: CardGiving, size: CardSizeClass, asOf: Date) => GivingFace;

/**
 * The frame's state from the face model, so the two never disagree. The gift rows come
 * with the workspace, so there is no read here to wait on or try again: empty or ready.
 */
function useFaceState(faceOf: FaceOf, title: string): CardState {
  const { giving, asOf } = useDonorCardData();
  const { importGiving } = useDonorsPage();
  const face = faceOf(giving, '1x1', asOf);
  if (face.state === 'ready') return { status: 'ready' };
  const action = importGiving
    ? { label: 'Import giving history', onClick: importGiving }
    : tabDoor('donors', 'Import giving history');
  return emptyCardState({ title, message: face.line, action });
}

const useGivingState = () => useFaceState(givingFace, 'No gifts this year');
const useRetentionState = () => useFaceState(retentionFace, 'No one came back');
const useGiftSizesState = () => useFaceState(giftSizesFace, 'No gift sizes yet');
const useReportsState = () => useFaceState(reportsFace, 'No giving report yet');
const useStatementsState = () => useFaceState(statementsFace, 'No statements yet');

function useGivingChart(): ChartModel {
  const { giving, asOf } = useDonorCardData();
  return givingChartModel(giving, asOf);
}

function useRetentionDonut(): ChartModel {
  const { giving } = useDonorCardData();
  const row = giving.retention.years.find((y) => y.retentionRate !== null && !y.partialYear);
  const pct = Math.round((row?.retentionRate ?? 0) * 100);
  const caveat = shortRead(giving, false).caveat;
  const rings = row
    ? [
        { id: 'retained', label: 'Came back', display: row.retained.toLocaleString('en-US'), pct },
        {
          id: 'new',
          label: 'New',
          display: row.newDonors.toLocaleString('en-US'),
          pct: row.donors > 0 ? Math.round((row.newDonors / row.donors) * 100) : 0,
        },
        {
          id: 'lapsed',
          label: 'Not back',
          display: row.lapsed.toLocaleString('en-US'),
          pct: row.priorYearDonors > 0 ? Math.round((row.lapsed / row.priorYearDonors) * 100) : 0,
        },
      ]
    : [];
  return {
    headline: {
      display: `${pct}%`,
      unit: row ? `of ${row.year - 1}'s donors` : undefined,
      zero: pct === 0,
    },
    status: caveat
      ? { label: caveat, tone: 'warn' }
      : { label: `${(row?.retained ?? 0).toLocaleString('en-US')} came back`, tone: 'ok' },
    line: row ? `gave again in ${row.year}` : undefined,
    plot: { variant: 'donut', rings },
    plotLabel: row
      ? `${pct}% of ${row.year - 1}'s donors gave again in ${row.year}.`
      : 'Donor retention.',
    zeroLine: 'No donor retention to show yet.',
    action: { label: 'Open retention report' },
  };
}

function useGiftSizesBars(): ChartModel {
  const { giving } = useDonorCardData();
  const { amounts, median, year } = giving.thisYear;
  const counts = countBySize(amounts);
  const caveat = shortRead(giving, false).caveat;
  return {
    headline: { display: v8Usd(median ?? 0), unit: 'median', zero: (median ?? 0) === 0 },
    status: caveat
      ? { label: caveat, tone: 'warn' }
      : {
          label: `${counts[2].toLocaleString('en-US')} ${plural(counts[2], 'gift')} $1,000+`,
          tone: 'ok',
        },
    line: `${amounts.length.toLocaleString('en-US')} ${plural(amounts.length, 'gift')} in ${year}, ${THIS_YEAR}`,
    plot: {
      variant: 'bars',
      columns: [
        { label: '<$100', values: [counts[0]] },
        { label: '$100-$999', values: [counts[1]] },
        { label: '$1,000+', values: [counts[2]] },
      ],
    },
    plotLabel: `Gifts by size in ${year}: ${counts[0]} under $100, ${counts[1]} from $100 to $999, ${counts[2]} of $1,000 and up.`,
    zeroLine: 'No gifts are recorded this year yet.',
    action: { label: 'Open gift bands' },
  };
}

function useReportsFigure(view: StencilView): FigureModel {
  const { giving } = useDonorCardData();
  const face = reportsFace(giving, view.sizeClass);
  const count = face.value ?? 0;
  return {
    value: { display: count.toLocaleString('en-US'), zero: count === 0 },
    status: face.caveat ? { label: face.caveat, tone: 'warn' } : undefined,
    line: face.line,
    action: { label: 'Open reports' },
  };
}

function useStatementsFigure(): FigureModel {
  const { giving } = useDonorCardData();
  const face = statementsFace(giving);
  const count = face.value ?? 0;
  return {
    value: { display: count.toLocaleString('en-US'), zero: count === 0 },
    status: face.caveat ? { label: face.caveat, tone: 'warn' } : undefined,
    line: face.line,
  };
}

export const givingCard: CardModule = {
  card: defineCard({
    key: 'giving',
    title: 'Giving this year',
    page: 'donors',
    group: 'money-totals',
    size: {
      min: s(1, 1),
      max: s(4, 2),
      presets: [s(1, 1), s(2, 1), s(1, 2), s(2, 2), s(4, 2)],
      defaultSize: s(2, 1),
    },
  }),
  icon: HandCoins,
  popup: {
    size: 'wide',
    sentence: 'What came in since January 1, and how it compares with last year.',
    source:
      'Completed gifts in this workspace, by the date each was received. The year runs January 1 through today.',
    picture: true,
  },
  useCardState: useGivingState,
  stencil: { kind: 'chart', useModel: useGivingChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useGivingExpanded },
};

export const retentionCard: CardModule = {
  card: defineCard({
    key: 'retention',
    title: 'Who came back',
    page: 'donors',
    group: 'donor-detail',
    size: { min: s(1, 1), max: s(2, 1), presets: [s(1, 1), s(2, 1)], defaultSize: s(1, 1) },
  }),
  icon: Repeat,
  popup: {
    size: 'wide',
    sentence: "How many of one year's donors gave again the next year.",
    source:
      'Completed gifts by calendar year. The year in progress is left out until it ends, because its rate can only rise.',
  },
  useCardState: useRetentionState,
  stencil: { kind: 'chart', useModel: useRetentionDonut },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useRetentionExpanded },
};

export const giftSizesCard: CardModule = {
  card: defineCard({
    key: 'gift-sizes',
    title: 'Gift sizes',
    page: 'donors',
    group: 'donor-detail',
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(2, 1), s(1, 2), s(2, 2)],
      defaultSize: s(1, 2),
    },
  }),
  icon: Coins,
  popup: {
    size: 'wide',
    sentence: "This year's gifts by size, smallest to largest.",
    source:
      'Completed gifts since January 1, by amount: under $100, $100 to $999, and $1,000 and up.',
    picture: true,
  },
  useCardState: useGiftSizesState,
  stencil: { kind: 'chart', useModel: useGiftSizesBars },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useGiftSizesExpanded },
};

export const reportsCard: CardModule = {
  card: defineCard({
    key: 'reports',
    title: 'Reports',
    page: 'donors',
    group: 'donor-detail',
    size: { min: s(1, 1), max: s(2, 1), presets: [s(1, 1), s(2, 1)], defaultSize: s(1, 1) },
  }),
  icon: FileChartColumn,
  popup: {
    size: 'wide',
    sentence: 'Retention, lapsed donors and year-end statements, from your gift history.',
    source: 'Every completed gift in this workspace, by the date each was received.',
  },
  useCardState: useReportsState,
  stencil: { kind: 'figure', useModel: useReportsFigure },
  expanded: { kind: 'media-gallery', shape: 'wide', useModel: useReportsExpanded },
};

export const statementsCard: CardModule = {
  card: defineCard({
    key: 'statements',
    title: 'Year-end statements',
    page: 'donors',
    group: 'donor-detail',
    size: 'fixed',
  }),
  icon: ScrollText,
  popup: {
    size: 'lg',
    sentence: 'One statement per donor for a year, itemized and ready to print.',
    source:
      'Completed gifts in the year, at the full amount given. No deductible amount is recorded.',
  },
  useCardState: useStatementsState,
  stencil: { kind: 'figure', useModel: useStatementsFigure },
  expanded: { kind: 'media-gallery', shape: 'wide', useModel: useStatementsExpanded },
};
