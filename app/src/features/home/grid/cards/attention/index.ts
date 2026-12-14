/** Home's attention cards: what waits on the viewer, and what Phil ran. */
import type { CardModule } from '@features/widgets';
import { philModule } from './philCard';
import { waitingModule } from './waitingCard';

export const attentionCards: readonly CardModule[] = [waitingModule, philModule];
