/**
 * The outreach cards (maps/donors.md, `donors-cards-outreach`): `outreach`, `thanks`,
 * and the gallery's `automations`. The Outreach pop-up opens on the state
 * `useDonorsPage().outreachState` names, so an old `activity` or `mailers` address lands
 * on Waiting or Drafts. The registry reads this list and the page's seeds already name the
 * first two, so nothing else changes.
 */
import type { CardModule } from '@features/widgets';
import { automationsCard, outreachCard, thanksCard } from './cards';

export const OUTREACH_CARDS: readonly CardModule[] = [outreachCard, thanksCard, automationsCard];
