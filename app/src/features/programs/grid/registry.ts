/**
 * The Programs page's cards: every module from every group, and the page's default
 * layout (pages.md, Programs). A card group adds its modules to its own list; the page
 * reads the lists and nothing else, so a card cell never edits this file.
 */
import { cardRegistry } from '@features/widgets';
import type { CardModule, CardRegistry, LayoutSeed } from '@features/widgets';
import { directoryCard } from './cards/core/directoryCard';
import { enrolledCard } from './cards/core/enrolledCard';
import { FUNDING_CARDS } from './cards/funding';
import { PEOPLE_CARDS } from './cards/people';
import { WORKSPACE_CARDS } from './cards/workspaces';

export const PROGRAMS_CARD_MODULES: readonly CardModule[] = [
  enrolledCard,
  directoryCard,
  ...PEOPLE_CARDS,
  ...FUNDING_CARDS,
  ...WORKSPACE_CARDS,
];

/**
 * The cards on the page by default, in order, each at the size pages.md gives it, which
 * is each card's own default. A key whose card is not built yet is left out by the grid,
 * so the page fills in as the card cells land.
 */
export const PROGRAMS_SEEDS: readonly LayoutSeed[] = [
  'enrolled',
  'directory',
  'funding',
  'finances.budgets',
  'waitlist',
  'openings',
  'intake',
  'reports',
];

export function programsCardRegistry(): CardRegistry {
  return cardRegistry('programs', PROGRAMS_CARD_MODULES);
}
