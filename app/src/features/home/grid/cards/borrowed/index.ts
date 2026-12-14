/**
 * The four cards Home borrows (pages.md): `finances.runway`, `grants.deadlines`,
 * `donors.today` and `programs.enrolled`. Each is its page's own card, reached through
 * that page's feature barrel the first time it is drawn (`sources.tsx`), and keeps its
 * page's colour, group, face and pop-up; none reads Home's page data. What the grid
 * needs before anything loads (name, sizes, group, icon, pop-up words) is copied here
 * from each page's module, and `index.test.tsx` holds every copy to the module it names.
 * Home places all four at 1x1 (`HOME_SEEDS`); each still grows as far as its page allows.
 */
import { CalendarClock, HeartHandshake, Landmark, Users } from 'lucide-react';
import { cardSize as s } from '@features/widgets';
import type { CardModule, CardViewer } from '@features/widgets';
import { borrowCard } from './borrowCard';
import type { BorrowedHost } from './borrowCard';
import type { PAGE_ENTRIES } from './sources';

/**
 * A card's page entry. The four share a chunk of their own, so Home's first load holds
 * only the copies below and the wrapper, never a page barrel or the files it preloads.
 */
function pageEntry(key: keyof typeof PAGE_ENTRIES): () => Promise<BorrowedHost> {
  // eslint-disable-next-line no-restricted-syntax -- the pages' entries load with the first borrowed card drawn or opened, never in Home's first load
  return () => import('./sources').then((sources) => sources.PAGE_ENTRIES[key]());
}

/** Finances: volunteers and interns look only; staff on that page tidy the record. */
const financeViewOnly = (viewer: CardViewer): string | null =>
  viewer.tier >= 5 ? 'Staff on the Finances page' : null;

export const runwayCard: CardModule = borrowCard({
  card: {
    key: 'runway',
    title: 'Cash on hand',
    page: 'finances',
    group: 'money-totals',
    size: {
      min: s(1, 1),
      max: s(4, 2),
      presets: [s(1, 1), s(2, 1), s(2, 2), s(4, 2)],
      defaultSize: s(2, 2),
    },
  },
  icon: Landmark,
  popup: {
    size: 'wide',
    sentence: 'How long the money that is free to spend can keep you running.',
    source: 'From your cash accounts and fund register, the same figures the Overview divides.',
    picture: true,
  },
  viewOnly: financeViewOnly,
  load: pageEntry('runway'),
});

export const deadlinesCard: CardModule = borrowCard({
  card: {
    key: 'deadlines',
    title: 'Deadlines',
    page: 'grants',
    group: 'grants',
    size: {
      min: s(1, 1),
      max: s(4, 2),
      presets: [s(1, 1), s(2, 1), s(1, 2), s(2, 2), s(4, 2)],
      defaultSize: s(2, 2),
    },
  },
  icon: CalendarClock,
  popup: {
    size: 'wide',
    sentence: 'Every open application with a date still to meet, nearest first.',
    source: 'From each application and its grant listing, as recorded on the Grants page.',
  },
  load: pageEntry('deadlines'),
});

export const todayCard: CardModule = borrowCard({
  card: {
    key: 'today',
    title: 'Today',
    page: 'donors',
    group: 'donor-detail',
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(2, 1), s(1, 2), s(2, 2)],
      defaultSize: s(2, 2),
    },
  },
  icon: HeartHandshake,
  popup: {
    size: 'wide',
    source:
      'The lists on Today: to thank, gone quiet and becoming major. To thank counts recent givers with a gift not yet thanked in Mind Light. A person on two counts once.',
  },
  load: pageEntry('today'),
});

export const enrolledCard: CardModule = borrowCard({
  card: {
    key: 'enrolled',
    title: 'People enrolled',
    page: 'programs',
    group: 'programs',
    hasSummaryFace: true,
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(2, 1), s(2, 2)],
      defaultSize: s(2, 2),
    },
  },
  icon: Users,
  popup: {
    size: 'wide',
    sentence: 'Who is enrolled in each program, and the people served in the last 30 days.',
    source: 'From your program enrollments and the people served count.',
  },
  load: pageEntry('enrolled'),
});

/** In pages.md order. The registry lists them after Home's own cards. */
export const borrowedCards: readonly CardModule[] = [
  runwayCard,
  deadlinesCard,
  todayCard,
  enrolledCard,
];
