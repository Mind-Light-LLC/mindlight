/**
 * The page's own cards, `today` and `lapsed` (maps/donors.md, `donors-grid-screens`).
 * The three group folders beside this one are the card cells'; each adds its modules
 * to its own list and the registry reads all four.
 */
import type { CardModule } from '@features/widgets';
import { lapsedCard, todayCard } from './cards';

export const TODAY_CARDS: readonly CardModule[] = [todayCard, lapsedCard];
