/**
 * @module features/donors
 */
import type { CardModule } from '@features/widgets';
export { default as DonorsView } from './DonorsView';
/**
 * The sub-tab catalog and retired-tab aliases, exported so
 * `workspaceRegistry.navigable.test.ts` can hold every `donors:<subTab>` Phil
 * target to a tab this body renders or redirects.
 */
export { DONORS_TAB_GROUPS, DONORS_RETIRED_TAB_HOMES } from './donorsTabGroups';
export { default as ContentPreviewPage } from './NewsletterBuilder/ContentPreviewPage';
/**
 * The pledge spine. Commitments owns the writes; other workspaces read the same
 * rows through this hook rather than keeping a second, invented copy. The
 * campaigns quiet-phase Lead Gift is the first such reader.
 */

/**
 * The Today card other pages borrow (.claude/plans/workspace-card-grid/cells.md,
 * "Borrowed cards"; Home places it as `donors.today`). The entry is lazy, so a page
 * that lists the card loads its module, the attention lists and Phil's read with
 * its first card page, never with this barrel. Wrap the card in
 * `DonorPeopleProvider`, which makes the one donor list read and folds Today's
 * people from it, instead of the Donors page's full provider.
 */
export const loadDonorsTodayCard = (): Promise<CardModule> =>
  // eslint-disable-next-line no-restricted-syntax -- the borrowed card's tab bodies load with the page that lists it, not with every reader of this barrel
  import('./grid/cards/today/cards').then((m) => m.todayCard);
export { DonorPeopleProvider, useDonorPeople } from './grid/data/cardHost';
export type { DonorPeopleRead } from './grid/data/cardHost';
export type { DonorPeople } from './grid/data/DonorCardData';
export {
  CrmOrganizationAccountsPanel,
  DonationCreditBadge,
  DonorDuplicateMergeQueue,
  PledgeScheduleCard,
  type CrmOrganizationAccountsPanelProps,
  type DonationCreditBadgeProps,
  type DonorDuplicateMergeQueueProps,
  type DuplicateMergeCandidate,
  type DuplicatePartySummary,
  type PledgeScheduleCardProps,
} from './crm-universal';
