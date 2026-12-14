/**
 * The workspaces group (maps/programs.md): `openings` ("Programs without a lead") and the
 * gallery's `templates` and `stories`.
 */
import type { CardModule } from '@features/widgets';
import { openingsCard } from './openingsCard';
import { storiesCard } from './storiesCard';
import { templatesCard } from './templatesCard';

export { openingsCard, storiesCard, templatesCard };

export const WORKSPACE_CARDS: readonly CardModule[] = [openingsCard, templatesCard, storiesCard];
