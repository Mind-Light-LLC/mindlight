/**
 * The Finances page's cards: its registry, its default layout and the reads the cards on
 * it switch on (pages.md; cells.md, "Finances"). Every card group under `cards/` lists
 * its modules in its own `index.ts`, so a card cell adds a card without editing this
 * file, and a card the registry does not hold yet is simply not on the page. This is also
 * the entry another page borrows a Finance card through (`borrowFinanceCards`), so
 * borrowing loads the cards and their data, never the Finances page itself.
 */
import type { ReactNode } from 'react';
import { cardRegistry } from '@features/widgets';
import type { CardLayoutStore, CardModule, CardRegistry, LayoutSeed } from '@features/widgets';
import type { FinancialsNonprofit } from '../financials-view/types';
import { FUNDS_CARDS } from './cards/funds';
import { MONEY_CARDS } from './cards/money';
import { runwayCard } from './cards/page/runwayCard';
import { waitingCard } from './cards/page/waitingCard';
import { booksCpaCard } from './cards/reporting/booksCpaCard';
import { upNextCard } from './cards/reporting/upNextCard';
import { SPENDING_CARDS } from './cards/spending';
import { FinanceCardDataProvider } from './financeCardData';
import type { FinanceCardModule, FinanceCardRead } from './financeCardData';

/** Borrowable and seeded Finances cards; gallery-only reporting cards join in FinanceCardPage. */
export const FINANCE_CARDS: readonly FinanceCardModule[] = [
  runwayCard,
  waitingCard,
  ...MONEY_CARDS,
  ...FUNDS_CARDS,
  ...SPENDING_CARDS,
  booksCpaCard,
  upNextCard,
];

export const financeRegistry: CardRegistry = cardRegistry('finances', FINANCE_CARDS);

/**
 * The page before anyone arranges it: the daily and weekly operator action cards
 * (`runway`, `waiting`, `income`, `spending`, `bills`, `funds`, `budgets`, `payroll`,
 * `recurring-expenses`, `allocation-bases`), each at its own default size. Specialist,
 * summary, and periodic cards (`money-flow`, `up-next`, `requests`, `payouts`, `pledges`,
 * `statements`, `board-packet`, `tax`, `audit`, and others) stay one click away in the
 * card gallery. A key whose card has not landed yet is left out by the grid.
 */
export const FINANCE_SEEDS: readonly LayoutSeed[] = [
  'runway',
  'waiting',
  'income',
  'spending',
  'bills',
  'funds',
  'budgets',
  'payroll',
  'recurring-expenses',
  'allocation-bases',
  'books-cpa',
];

export const FINANCE_SEED_KEYS: readonly string[] = FINANCE_SEEDS.map((seed) =>
  typeof seed === 'string' ? seed : seed.key,
);

/** The reads to switch on for these cards, each once, in a stable order. Unknown keys read nothing. */
export function financeReads(
  keys: readonly (string | null | undefined)[],
  cards: readonly FinanceCardModule[] = FINANCE_CARDS,
): FinanceCardRead[] {
  const byKey = new Map(cards.map((module) => [module.card.key, module.reads ?? []]));
  const wanted = new Set<FinanceCardRead>();
  for (const key of keys) {
    for (const read of byKey.get(key ?? '') ?? []) wanted.add(read);
  }
  return [...wanted].sort();
}

/** A saved row, as the store's own `load` gives it (the barrel does not export the type). */
type SavedRow = Awaited<ReturnType<CardLayoutStore['load']>>[number];

const placedKeys = (rows: readonly SavedRow[]): string[] | null => {
  const keys = rows.filter((row) => !row.removed).map((row) => row.key);
  return rows.length > 0 ? keys : null;
};

/**
 * A store that tells the page which cards are on it, from what it loads and what it
 * saves, so the page can switch on the reads those cards name. Null means nobody has
 * arranged the page, so the default layout is what is placed.
 */
export function watchPlacedCards(
  store: CardLayoutStore,
  onPlaced: (keys: string[] | null) => void,
): CardLayoutStore {
  return {
    async load(scope) {
      const rows = await store.load(scope);
      onPlaced(placedKeys(rows));
      return rows;
    },
    async save(scope, rows) {
      await store.save(scope, rows);
      onPlaced(placedKeys(rows));
    },
    subscribe: store.subscribe?.bind(store),
  };
}

/**
 * The Finance cards another page places, by bare key (`runway` for `finances.runway`),
 * as the registry holds them now. A key no card has landed for yet is left out, so a
 * borrowing page never has to be edited when a Finance card arrives.
 */
export function borrowFinanceCards(keys: readonly string[]): CardModule[] {
  return keys.flatMap((key) => {
    const module = financeRegistry.modules.get(key);
    return module ? [module] : [];
  });
}

export interface FinanceBorrowedDataProps {
  nonprofit: FinancialsNonprofit;
  /** The Finance cards placed on the borrowing page, by bare key. Only their reads run. */
  keys: readonly string[];
  setDashboardTab?: (tab: string) => void;
  children: ReactNode;
}

/** The data a borrowed Finance card reads, mounted above the borrowing page's grid. */
export function FinanceBorrowedData(props: FinanceBorrowedDataProps) {
  const { nonprofit, keys, setDashboardTab, children } = props;
  return (
    <FinanceCardDataProvider
      nonprofit={nonprofit}
      reads={financeReads(keys)}
      setDashboardTab={setDashboardTab}
    >
      {children}
    </FinanceCardDataProvider>
  );
}
