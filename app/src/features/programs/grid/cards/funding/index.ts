/**
 * The funding group (maps/programs.md): `funding` (Funded through), the borrowed
 * `finances.budgets` (Program budgets), `reports` (Funder reports), and the gallery's
 * `portfolio` (Portfolio).
 */
import type { CardModule } from '@features/widgets';
import { borrowedBudgetsCard } from './borrowedBudgetsCard';
import { fundingCard, portfolioCard } from './fundingCard';
import { reportsCard } from './reportsCard';

export { borrowedBudgetsCard, fundingCard, portfolioCard, reportsCard };

export const FUNDING_CARDS: readonly CardModule[] = [
  fundingCard,
  borrowedBudgetsCard,
  reportsCard,
  portfolioCard,
];
