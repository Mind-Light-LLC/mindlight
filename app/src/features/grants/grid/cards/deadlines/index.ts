/**
 * The deadlines group: `deadlines` and `approvals` (workspace-card-grid/pages.md). The
 * registry imports this list; a borrowing page takes `deadlinesCard` through the feature
 * barrel's lazy entry.
 */
import type { CardModule } from '@features/widgets';
import { approvalsCard } from './approvalsCard';
import { deadlinesCard } from './deadlinesCard';

export { approvalsCard, deadlinesCard };
export const DEADLINES_CARDS: readonly CardModule[] = [deadlinesCard, approvalsCard];
