/**
 * Sample models for the stencil gallery's chart stencil: one card for the stencil and
 * one ready chart per variant, each the shape a face draws today. Every name, date and
 * amount is a sample, not an organization's data.
 */
import { ChartColumn } from 'lucide-react';
import type { ChartModel, ChartVariant } from '@features/widgets';
import type { StencilSample } from './stencilGalleryFaceSamples';

const COLUMNS = [
  { label: 'Jul', values: [3.1, 1.2, 0.4] },
  { label: 'Aug', values: [2.8, 2.4, 0] },
  { label: 'Sep', values: [3.6, 1.1, 1.8] },
  { label: 'Oct', values: [4.2, 2.6, 0.5] },
  { label: 'Nov', values: [3.9, 1.4, 0.3] },
  { label: 'Dec', values: [5.1, 0.9, 1.2] },
];

const BARS: ChartModel = {
  headline: { display: '$32,400' },
  status: { label: 'Up 8%', tone: 'ok' },
  line: 'Six months, by channel.',
  plot: { variant: 'bars', columns: COLUMNS, series: ['Donations', 'Grants', 'Events'] },
  plotLabel: 'Income by month, July to December, stacked by channel.',
  zeroLine: 'No income was recorded in these six months.',
  action: { label: 'Open income' },
};

export const CHART_SAMPLE: StencilSample<'chart'> = {
  title: 'Income',
  page: 'finances',
  icon: ChartColumn,
  purpose: 'A headline and one chart. Legend rows open the pop-up at their slice.',
  ready: BARS,
  zero: {
    headline: { display: '$0', zero: true },
    line: BARS.line,
    plot: { variant: 'bars', columns: COLUMNS.map((column) => ({ ...column, values: [0] })) },
    plotLabel: BARS.plotLabel,
    zeroLine: BARS.zeroLine,
    action: BARS.action,
  },
};

const FLOW = {
  src: [
    ['Donations', 18],
    ['Grants', 12],
    ['Events', 4],
  ],
  mid: [
    ['Programs', 24],
    ['Operations', 10],
  ],
  dst: [
    ['Food pantry', 14],
    ['Tutoring', 10],
    ['Rent', 10],
  ],
  a: [
    [0, 0, 12],
    [0, 1, 6],
    [1, 0, 10],
    [1, 1, 2],
    [2, 0, 2],
    [2, 1, 2],
  ],
  b: [
    [0, 0, 14],
    [0, 1, 10],
    [1, 2, 10],
  ],
} as const;

/** [id, label, funder, width, tone, amount, ending soon] for each funded program. */
const LANES = [
  ['pantry', 'Food pantry', 'Harbor Fund', 80, 's1', '$40K', false],
  ['tutoring', 'Tutoring', 'County grant', 55, 's2', '$30K', false],
  ['coats', 'Winter coats', 'Unrestricted', 25, 's3', '$22K', true],
] as const;

/** One ready chart per variant, each the shape a face draws today. */
export const CHART_VARIANT_SAMPLES: Record<ChartVariant, ChartModel> = {
  bars: BARS,
  area: {
    headline: { display: '7.5', unit: 'months of runway' },
    status: { label: 'Steady', tone: 'ok' },
    line: 'Cash after planned spending, the next six months.',
    plot: { variant: 'area', points: [52, 50, 47, 49, 44, 41], axis: ['Jan', 'Mar', 'Jun'] },
    plotLabel: 'Cash on hand, January to June, falling from $52K to $41K.',
    zeroLine: 'There is no cash to project.',
  },
  spark: {
    headline: { display: '68%', unit: 'donors kept' },
    plot: { variant: 'spark', points: [61, 63, 62, 66, 65, 68] },
    plotLabel: 'Donor retention over six years, from 61% to 68%.',
    zeroLine: 'No donors are on record yet.',
  },
  donut: {
    headline: { display: '3', unit: 'funds' },
    line: 'Spent against each award.',
    plot: {
      variant: 'donut',
      rings: [
        { id: 'harbor', label: 'Harbor Fund', display: '72%', pct: 72 },
        { id: 'county', label: 'County grant', display: '45%', pct: 45 },
        { id: 'unrestricted', label: 'Unrestricted', display: '30%', pct: 30 },
      ],
    },
    plotLabel: 'Share spent of three awards: 72%, 45% and 30%.',
    zeroLine: 'No awards are open.',
  },
  meters: {
    headline: { display: '$92,000', unit: 'budgeted' },
    status: { label: 'One near its limit', tone: 'warn' },
    plot: {
      variant: 'meters',
      rows: [
        { id: 'pantry', label: 'Food pantry', display: '$31K of $40K', value: 31, max: 40 },
        { id: 'tutoring', label: 'Tutoring', display: '$22K of $30K', value: 22, max: 30 },
        { id: 'coats', label: 'Winter coats', display: '$21K of $22K', value: 21, max: 22 },
      ],
    },
    plotLabel: 'Spent against budget for three programs.',
    zeroLine: 'No budgets are set.',
  },
  strip: {
    headline: { display: '3', unit: 'ways shared costs split' },
    line: 'How shared costs are split.',
    plot: {
      variant: 'strip',
      parts: [
        { id: 'programs', label: 'Programs', display: '62%', value: 62 },
        { id: 'admin', label: 'Administration', display: '24%', value: 24 },
        { id: 'fundraising', label: 'Fundraising', display: '14%', value: 14 },
      ],
    },
    plotLabel: 'Shared costs: programs 62%, administration 24%, fundraising 14%.',
    zeroLine: 'No shared costs are split yet.',
  },
  sankey: {
    headline: { display: '$34,000', unit: 'this quarter' },
    plot: { variant: 'sankey', flow: FLOW },
    plotLabel: 'Money in from donations, grants and events, out to programs and operations.',
    zeroLine: 'No money moved this quarter.',
  },
  gantt: {
    headline: { display: 'Jun 30', unit: 'last award ends' },
    plot: {
      variant: 'gantt',
      lanes: LANES.map(([id, label, sublabel, widthPct, tone, amountLabel, warn]) => ({
        id,
        label,
        sublabel,
        startPct: 0,
        widthPct,
        tone,
        amountLabel,
        warn,
      })),
      axis: ['Today', 'Mar', 'Jun'],
      todayPct: 0,
    },
    plotLabel: 'Funding for three programs from today until each award ends.',
    zeroLine: 'No program has funding on record.',
  },
};
