/**
 * Every card the Donors page can show, by the key it is saved under (spec.md, "The
 * card"; pages.md, Donors). A card cell adds a module to its group's list and nothing
 * here changes. A borrowed card, such as `finances.income` for the gallery, is another
 * page's module listed here unchanged, saved under `<page>.<key>`.
 */
import { cardRegistry } from '@features/widgets';
import type { CardRegistry } from '@features/widgets';
import { CRM_UNIVERSAL_CARDS } from './cards/crmUniversal';
import { GIVING_CARDS } from './cards/giving';
import { OUTREACH_CARDS } from './cards/outreach';
import { PEOPLE_CARDS } from './cards/people';
import { TODAY_CARDS } from './cards/today';

export const DONORS_CARD_REGISTRY: CardRegistry = cardRegistry('donors', [
  ...TODAY_CARDS,
  ...GIVING_CARDS,
  ...OUTREACH_CARDS,
  ...PEOPLE_CARDS,
  ...CRM_UNIVERSAL_CARDS,
]);
