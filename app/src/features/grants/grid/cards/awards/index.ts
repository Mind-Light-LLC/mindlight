/**
 * The awards group: `awards`, with `declines` and `reports` in the gallery
 * (workspace-card-grid/pages.md). Owned by the `grants-cards-awards` cell. The registry
 * imports this list. The Programs page reuses the Funder reports pop-up,
 * `FunderReportsPopup` in `reportsCard.tsx`, under the Grants cards host.
 */
import type { CardModule } from '@features/widgets';
import { awardsCard } from './awardsCard';
import { declinesCard } from './declinesCard';
import { reportsCard } from './reportsCard';

export const AWARDS_CARDS: readonly CardModule[] = [awardsCard, declinesCard, reportsCard];
