/**
 * The giving cards (maps/donors.md, `donors-cards-giving`): `giving`, `retention`,
 * `gift-sizes`, and the gallery's `reports` and `statements`. The registry reads this list
 * and the page's seeds already name the first three, so nothing else changes.
 */
import type { CardModule } from '@features/widgets';
import { giftSizesCard, givingCard, reportsCard, retentionCard, statementsCard } from './cards';

export const GIVING_CARDS: readonly CardModule[] = [
  givingCard,
  retentionCard,
  giftSizesCard,
  reportsCard,
  statementsCard,
];
