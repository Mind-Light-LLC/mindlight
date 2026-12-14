/**
 * Home's card registry and default layout (pages.md, "Home"). The registry reads the three
 * card group lists, so a card cell adds its module to its own folder's `index.ts` and
 * touches nothing here. The seeds name Home's eight cards in the page's order; a key
 * whose module has not landed is left out of the default layout by `defaultLayout`, so
 * `since` and `week` take their places the moment their cell lands. The four borrowed
 * cards sit at 1x1 where pages.md places them, after `waiting`.
 */
import { cardRegistry, cardSize } from '@features/widgets';
import type { CardModule, CardRegistry, LayoutSeed } from '@features/widgets';
import { attentionCards } from './cards/attention';
import { borrowedCards } from './cards/borrowed';
import { recordCards } from './cards/record';

/** Every module Home can place, own cards first. */
export const HOME_CARD_MODULES: readonly CardModule[] = [
  ...attentionCards,
  ...recordCards,
  ...borrowedCards,
];

/** A borrowed card on Home is one cell, whatever size its own page gives it. */
const ONE_CELL = cardSize(1, 1);

/** The default page, in pages.md order. Module level, so the page never rebuilds it. */
export const HOME_SEEDS: readonly LayoutSeed[] = [
  'waiting',
  { key: 'finances.runway', size: ONE_CELL },
  { key: 'grants.deadlines', size: ONE_CELL },
  { key: 'donors.today', size: ONE_CELL },
  { key: 'programs.enrolled', size: ONE_CELL },
  'since',
  'week',
  'phil',
];

export const homeCardRegistry: CardRegistry = cardRegistry('home', HOME_CARD_MODULES);
