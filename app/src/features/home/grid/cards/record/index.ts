/**
 * Home's record cards: `since` ("Since you last looked") and `week` ("This week")
 * from pages.md. Registered automatically through `HOME_CARD_MODULES` and `HOME_SEEDS`.
 */
import type { CardModule } from '@features/widgets';
import { sinceModule } from './sinceCard';
import { weekModule } from './weekCard';

export const recordCards: readonly CardModule[] = [sinceModule, weekModule];
