/**
 * Fixture cards for the card page preview (`/__previews/card-grid`): one page of sample
 * modules that covers every size class (1x1, wide, tall, large), a fixed card, a
 * resizable card, every state (loading, could not load, nothing recorded, ready), one
 * view-only card and one borrowed card, with a few more in the gallery. Every number here
 * is sample data and the page says so. Nothing reads or writes a record.
 */
import { CalendarClock, FileText, Landmark, PiggyBank, Scale, Users, Wallet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  blueprintCardToSampleModel,
  cardRegistry,
  cardSize as s,
  createListCardModule,
  defineCard,
  packToPlan,
} from '@features/widgets';
import type {
  AnimatedNumberProps,
  CardModule,
  CardRegistry,
  CardSizeRange,
  CardSpec,
  CardState,
  LayoutSeed,
  WorkspaceBlueprint,
  WorkspacePackStarterPlan,
} from '@features/widgets';

const USD = { style: 'currency', currency: 'USD', maximumFractionDigits: 0 } as const;

/** What a sample face shows: a number with its format, or a count with a unit. */
interface Sample {
  value: number;
  format?: AnimatedNumberProps['format'];
  suffix?: string;
  line: string;
}

const ready: CardState = { status: 'ready' };
const RANGE: CardSizeRange = {
  min: s(1, 1),
  max: s(4, 2),
  presets: [s(1, 1), s(2, 1), s(2, 2), s(4, 2)],
};

interface Fixture {
  spec: CardSpec;
  icon: LucideIcon;
  sample: Sample;
  state?: CardState;
  sentence: string;
  viewOnly?: string;
}

function fixture({ spec, icon, sample, state = ready, sentence, viewOnly }: Fixture): CardModule {
  const card = defineCard(spec);
  return {
    card,
    icon,
    popup: { size: 'lg', sentence, source: 'Sample data drawn for this preview.' },
    useCardState: () => state,
    stencil: {
      kind: 'figure',
      useModel: (view) => {
        const display = sample.format
          ? new Intl.NumberFormat('en-US', sample.format).format(sample.value)
          : `${sample.value}${sample.suffix ?? ''}`;
        return {
          value: { display },
          line: view.visibility === 'summary' ? 'Totals only.' : sample.line,
        };
      },
    },
    expanded: {
      kind: 'dossier-split',
      shape: 'compact',
      useModel: (ctx) => ({
        listTitle: card.title,
        items: [
          {
            id: card.key,
            title: card.title,
            sub: sample.line,
            badge: `${sample.value}${sample.suffix ?? ''}`,
          },
        ],
        selectedId: card.key,
        detail: {
          eyebrow: 'Sample data drawn for this preview.',
          title: card.title,
          subtitle: sentence,
          pairs: [{ label: 'Summary', value: sample.line }],
          actions:
            card.key === 'runway'
              ? [{ id: 'go-income', label: 'Go to Money coming in', tone: 'primary' as const }]
              : [],
        },
        handlers: {
          onAction: (ev) => {
            if (ev.actionId === 'go-income') ctx.open('income');
          },
        },
        zeroLine: sentence,
      }),
    },
    viewOnly: viewOnly ? () => viewOnly : undefined,
  };
}

const money = { page: 'finances', group: 'money-totals', hasSummaryFace: true } as const;

/** The sample page: Finances, with one card borrowed from Grants and one from Donors. */
export const PREVIEW_MODULES: readonly CardModule[] = [
  fixture({
    spec: {
      ...money,
      key: 'runway',
      title: 'Cash on hand',
      size: { ...RANGE, defaultSize: s(2, 2) },
    },
    icon: Wallet,
    sample: { value: 48250, format: USD, line: 'About four months at the current pace.' },
    sentence: 'Enough for four months.',
  }),
  fixture({
    spec: {
      ...money,
      key: 'income',
      title: 'Money coming in',
      size: { ...RANGE, defaultSize: s(2, 1) },
    },
    icon: PiggyBank,
    sample: { value: 12400, format: USD, line: 'This month, from 31 gifts and 2 grants.' },
    sentence: 'A steady month.',
  }),
  fixture({
    spec: { ...money, key: 'waiting', title: 'Waiting on you', size: 'fixed' },
    icon: CalendarClock,
    sample: { value: 3, suffix: ' to do', line: 'Two approvals and one bill.' },
    sentence: 'Three things need a person.',
  }),
  fixture({
    spec: {
      ...money,
      key: 'funds',
      title: 'Funds and restrictions',
      size: { min: s(1, 1), max: s(2, 2), defaultSize: s(1, 2) },
    },
    icon: Scale,
    sample: { value: 5, suffix: ' funds', line: 'Two are restricted.' },
    state: { status: 'loading' },
    sentence: 'Still loading.',
  }),
  fixture({
    spec: {
      ...money,
      key: 'spending',
      title: 'Spending to sort',
      size: { min: s(1, 1), max: s(2, 2), defaultSize: s(1, 2) },
    },
    icon: FileText,
    sample: { value: 14, suffix: ' charges', line: 'Phil has a suggestion for each.' },
    state: { status: 'error', retry: () => undefined },
    sentence: 'Could not load just now.',
  }),
  fixture({
    spec: {
      ...money,
      key: 'budgets',
      title: 'Program budgets',
      size: { min: s(1, 1), max: s(2, 2), defaultSize: s(1, 2) },
    },
    icon: Landmark,
    sample: { value: 0, line: 'No budget yet.' },
    state: {
      status: 'empty',
      title: 'No budget yet',
      message: 'No program budget is recorded yet.',
      action: { label: 'Record a budget', onClick: () => undefined },
    },
    sentence: 'Nothing recorded yet.',
  }),
  fixture({
    spec: {
      ...money,
      group: 'accounts-and-payroll',
      key: 'payroll',
      title: 'Payroll',
      size: 'fixed',
    },
    icon: Users,
    sample: { value: 18900, format: USD, line: 'Next run on the 15th.' },
    sentence: 'Finance runs payroll.',
    viewOnly: 'Finance',
  }),
  fixture({
    spec: { key: 'deadlines', title: 'Deadlines', page: 'grants', group: 'grants', size: 'fixed' },
    icon: CalendarClock,
    sample: { value: 12, suffix: ' days', line: 'Until the nearest deadline.' },
    sentence: 'Twelve days to the nearest one.',
  }),
  fixture({
    spec: { ...money, key: 'board-packet', title: 'Board packet', size: 'fixed' },
    icon: FileText,
    sample: { value: 9, suffix: ' days', line: 'Until the next board meeting.' },
    sentence: 'The packet is half built.',
  }),
  fixture({
    spec: { ...money, key: 'tax', title: '990 and filings', size: 'fixed' },
    icon: Scale,
    sample: { value: 84, suffix: ' days', line: 'Until the 990 is due.' },
    sentence: 'Plenty of time.',
  }),
  fixture({
    spec: {
      key: 'today',
      title: 'Today',
      page: 'donors',
      group: 'donor-detail',
      hasSummaryFace: true,
      size: { min: s(1, 1), max: s(2, 2) },
    },
    icon: Users,
    sample: { value: 4, suffix: ' people', line: 'Worth a note today.' },
    sentence: 'Four people worth a note.',
  }),
];

export const PREVIEW_REGISTRY = cardRegistry('finances', PREVIEW_MODULES);

/** The cards on the page at first. The rest wait in the gallery. */
export const PREVIEW_DEFAULTS: readonly LayoutSeed[] = [
  'runway',
  'income',
  'waiting',
  'funds',
  'spending',
  'budgets',
  'payroll',
  'grants.deadlines',
];

export interface PackPreviewData {
  readonly plan: WorkspacePackStarterPlan;
  readonly registry: CardRegistry;
}

/**
 * Builds an in-memory `CardRegistry` and `WorkspacePackStarterPlan` from a
 * workspace blueprint's sample rows for `/__previews/card-grid?pack=<id>`.
 * Reads and writes zero records.
 */
export function buildPackPreview(blueprint: WorkspaceBlueprint): PackPreviewData {
  const plan = packToPlan(blueprint);
  const modules = blueprint.cards.map((card) =>
    createListCardModule({
      card,
      blueprint,
      model: blueprintCardToSampleModel(card),
      onAction: () => undefined,
    }),
  );
  return {
    plan,
    registry: cardRegistry('programs', modules),
  };
}
