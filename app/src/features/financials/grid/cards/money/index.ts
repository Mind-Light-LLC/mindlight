/**
 * Money coming in and money flow: `income`, `money-flow`; gallery `payouts`, `pledges`, `overview` (cells.md, finance-cards-money).
 * The card cell that owns this folder adds each card here, as a `FinanceCardModule`, and
 * edits nothing outside it: the registry in `../../financeCards.tsx` imports this list.
 */
import type { FinanceCardModule } from '../../financeCardData';
import { incomeCard } from './incomeCard';
import { moneyFlowCard } from './moneyFlowCard';
import { overviewCard } from './overviewCard';
import { payoutsCard } from './payoutsCard';
import { pledgesCard } from './pledgesCard';

/** In pages.md order: the two the page places, then the three the gallery holds. */
export const MONEY_CARDS: readonly FinanceCardModule[] = [
  incomeCard,
  moneyFlowCard,
  payoutsCard,
  pledgesCard,
  overviewCard,
];
