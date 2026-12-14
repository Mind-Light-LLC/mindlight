/**
 * The people group (maps/programs.md): `waitlist`, `intake` and the gallery's `people`.
 * Built by `programs-cards-people`, which adds each module to this list and touches no
 * file outside this folder. The registry reads the list as it is.
 */
import type { CardModule } from '@features/widgets';
import { peopleCard } from './peopleCard';
import { intakeCard, waitlistCard } from './statusCards';

export const PEOPLE_CARDS: readonly CardModule[] = [waitlistCard, intakeCard, peopleCard];
