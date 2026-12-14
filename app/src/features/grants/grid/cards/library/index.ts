/**
 * The library group: `library`, with `playbooks` and `audit` in the gallery
 * (workspace-card-grid/pages.md). Owned by the `grants-cards-library` cell, which fills this
 * list without touching any file outside this folder. The registry imports it as it is.
 */
import type { CardModule } from '@features/widgets';
import { auditCard } from './auditCard';
import { libraryCard } from './libraryCard';
import { playbooksCard } from './playbooksCard';

export const LIBRARY_CARDS: readonly CardModule[] = [libraryCard, playbooksCard, auditCard];
