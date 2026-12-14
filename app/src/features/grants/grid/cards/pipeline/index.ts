/**
 * The pipeline group: `applications`, `matches` and `draft` (workspace-card-grid/pages.md),
 * owned by the `grants-cards-pipeline` cell. The registry imports this list as it is.
 */
import type { CardModule } from '@features/widgets';
import { applicationsCard } from './applicationsCard';
import { draftCard } from './draftCard';
import { matchesCard } from './matchesCard';

export { applicationsCard, draftCard, matchesCard };
export const PIPELINE_CARDS: readonly CardModule[] = [applicationsCard, matchesCard, draftCard];
