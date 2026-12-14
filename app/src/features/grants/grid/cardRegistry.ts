/**
 * Every card the Grants page can show, and which sit on it by default
 * (workspace-card-grid/pages.md). Each card group has its own folder and its own list;
 * this file concatenates them, so a card cell adds a card by appending its module to the
 * list in `cards/<group>/index.ts` and never edits a shared file. A key the registry does
 * not hold yet is left out of the default layout until its card lands.
 */
import { cardRegistry } from '@features/widgets';
import type { CardModule, CardRegistry, LayoutSeed } from '@features/widgets';
import { AWARDS_CARDS } from './cards/awards';
import { DEADLINES_CARDS } from './cards/deadlines';
import { LIBRARY_CARDS } from './cards/library';
import { PIPELINE_CARDS } from './cards/pipeline';

export const GRANTS_CARD_MODULES: readonly CardModule[] = [
  ...DEADLINES_CARDS,
  ...PIPELINE_CARDS,
  ...AWARDS_CARDS,
  ...LIBRARY_CARDS,
];

export const grantsCardRegistry: CardRegistry = cardRegistry('grants', GRANTS_CARD_MODULES);

/**
 * The page by default, in order, each card at its own default size. The gallery holds the
 * rest (`playbooks`, `reports`, `audit`, `declines`, and `finances.funds` once it is
 * borrowed).
 */
export const GRANTS_SEEDS: readonly LayoutSeed[] = [
  'deadlines',
  'draft',
  'approvals',
  'matches',
  'applications',
  'awards',
  'library',
];
