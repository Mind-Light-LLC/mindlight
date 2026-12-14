/**
 * Funds and program budgets: `funds`, `budgets`; gallery `spend-down` (cells.md, finance-cards-funds).
 * The card cell that owns this folder adds each card here, as a `FinanceCardModule`, and
 * edits nothing outside it: the registry in `../../financeCards.tsx` imports this list.
 * Programs places `budgets` as `finances.budgets` through `borrowFinanceCards(['budgets'])`.
 */
import type { FinanceCardModule } from '../../financeCardData';
import { budgetsCard } from './budgetsCard';
import { fundsCard, spendDownCard } from './fundsCard';

export const FUNDS_CARDS: readonly FinanceCardModule[] = [fundsCard, budgetsCard, spendDownCard];
