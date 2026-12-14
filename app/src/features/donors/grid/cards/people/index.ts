/**
 * The people cards (maps/donors.md, `donors-cards-people`): `commitments`, and the
 * gallery's `directory`, `segments` and `new-donors`. Once `directory` is here, Today's
 * pop-up offers its add-a-donor door (`useDonorsPage().cardKeys`).
 */
import type { CardModule } from '@features/widgets';
import { commitmentsCard, directoryCard, newDonorsCard, segmentsCard } from './cards';

export const PEOPLE_CARDS: readonly CardModule[] = [
  commitmentsCard,
  directoryCard,
  segmentsCard,
  newDonorsCard,
];
