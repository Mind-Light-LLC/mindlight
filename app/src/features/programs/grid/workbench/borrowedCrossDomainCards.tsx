/**
 * Cross-domain cards (`finances.runway`, `grants.deadlines`, `donors.today`) made
 * available to custom workspaces on `ProgramsCardPage` as pure `stencil + expanded`
 * `CardModule`s backed by `@api` reads and `useWorkspaceData().donations`.
 */
import { CalendarClock, HeartHandshake, Landmark } from 'lucide-react';
import { cardSize as s, defineCard, type CardModule } from '@features/widgets';
import {
  useDeadlinesActions,
  useDeadlinesExpanded,
  useDeadlinesState,
  useDonorsTodayActions,
  useDonorsTodayExpanded,
  useDonorsTodayState,
  useRunwayExpanded,
  useRunwayFigure,
  useRunwayState,
} from './borrowedCrossDomainModels';

const gridSize = (maxC: number, includeTall: boolean) => ({
  min: s(1, 1),
  max: s(maxC, 2),
  presets: [
    s(1, 1),
    s(2, 1),
    ...(includeTall ? [s(1, 2)] : []),
    s(2, 2),
    ...(maxC === 4 ? [s(4, 2)] : []),
  ],
  defaultSize: s(2, 2),
});

export const borrowedRunwayCard: CardModule = {
  card: defineCard({
    key: 'runway',
    title: 'Cash on hand',
    page: 'finances',
    group: 'money-totals',
    size: gridSize(4, false),
  }),
  icon: Landmark,
  popup: {
    size: 'wide',
    sentence: 'How long the money that is free to spend can keep you running.',
    source: 'From your cash accounts and fund register, the same figures the Overview divides.',
    picture: true,
  },
  viewOnly: (v) => (v.tier >= 5 ? 'Staff on the Finances page' : null),
  useCardState: useRunwayState,
  stencil: { kind: 'figure', useModel: useRunwayFigure },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useRunwayExpanded },
};

export const borrowedDeadlinesCard: CardModule = {
  card: defineCard({
    key: 'deadlines',
    title: 'Deadlines',
    page: 'grants',
    group: 'grants',
    size: gridSize(4, true),
  }),
  icon: CalendarClock,
  popup: {
    size: 'wide',
    sentence: 'Every open application with a date still to meet, nearest first.',
    source: 'From each application and its grant listing, as recorded on the Grants page.',
  },
  useCardState: useDeadlinesState,
  stencil: { kind: 'actions', useModel: useDeadlinesActions },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useDeadlinesExpanded },
};

export const borrowedDonorsTodayCard: CardModule = {
  card: defineCard({
    key: 'today',
    title: 'Today',
    page: 'donors',
    group: 'donor-detail',
    size: gridSize(2, true),
  }),
  icon: HeartHandshake,
  popup: {
    size: 'wide',
    source:
      'The lists on Today: to thank, gone quiet and becoming major. To thank counts recent givers with a gift not yet thanked in Mind Light. A person on two counts once.',
  },
  useCardState: useDonorsTodayState,
  stencil: { kind: 'actions', useModel: useDonorsTodayActions },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useDonorsTodayExpanded },
};

export const BORROWED_CROSS_DOMAIN_CARDS: readonly CardModule[] = [
  borrowedRunwayCard,
  borrowedDeadlinesCard,
  borrowedDonorsTodayCard,
];
