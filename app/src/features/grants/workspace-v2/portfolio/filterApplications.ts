import type { EnrichedApplicationRow, RosterRow } from '../hooks/usePortfolioData';
import { applicationFunder, applicationTitle, isUntrackedApplication } from './applicationDisplay';
import { rosterDisplayName } from './rosterDisplay';
import {
  deadlineCountdown,
  isOpenStatus,
  toDisplayStatus,
  type DisplayStatusKey,
} from './statusModel';

export type ApplicationStatusFilter = 'all' | 'open' | DisplayStatusKey;

/** Sort order for the Trail board. Timeline folds into the board via this sort. */
export type ApplicationSortOrder = 'default' | 'deadline';

export interface ApplicationFilterState {
  searchQuery: string;
  statusFilter: ApplicationStatusFilter;
  assigneeFilter: string;
  sortBy: ApplicationSortOrder;
}

export const DEFAULT_APPLICATION_FILTERS: ApplicationFilterState = {
  searchQuery: '',
  statusFilter: 'all',
  assigneeFilter: 'all',
  sortBy: 'default',
};

function searchHaystack(application: EnrichedApplicationRow): string {
  return [
    applicationFunder(application),
    applicationTitle(application),
    application.status ?? '',
    toDisplayStatus(application.status).label,
    application.notes ?? '',
    ...(application.match_reasons ?? []),
  ]
    .join(' ')
    .toLowerCase();
}

export function filterApplications(
  applications: EnrichedApplicationRow[],
  filters: ApplicationFilterState,
): EnrichedApplicationRow[] {
  const query = filters.searchQuery.trim().toLowerCase();

  const matched = applications.filter((application) => {
    if (filters.statusFilter === 'open') {
      if (!isOpenStatus(application.status)) return false;
    } else if (filters.statusFilter !== 'all') {
      if (toDisplayStatus(application.status).key !== filters.statusFilter) return false;
    }

    if (filters.assigneeFilter === 'unassigned') {
      if (application.assignee_id) return false;
    } else if (filters.assigneeFilter !== 'all') {
      if (application.assignee_id !== filters.assigneeFilter) return false;
    }

    if (!query) return true;
    return searchHaystack(application).includes(query);
  });

  return filters.sortBy === 'deadline' ? sortApplicationsByDeadline(matched) : matched;
}

/**
 * Sort applications by nearest deadline first (countdown chips folded from the
 * old Timeline lens). Applications with no parseable deadline sort last, in
 * their original relative order. Pure, and stable for equal deadlines.
 */
export function sortApplicationsByDeadline(
  applications: EnrichedApplicationRow[],
): EnrichedApplicationRow[] {
  const now = new Date();
  return [...applications].sort((a, b) => {
    const aCountdown = deadlineCountdown(
      a.reminder_date ?? a.grant_opportunity?.deadline ?? null,
      now,
    );
    const bCountdown = deadlineCountdown(
      b.reminder_date ?? b.grant_opportunity?.deadline ?? null,
      now,
    );
    if (aCountdown.none && bCountdown.none) return 0;
    if (aCountdown.none) return 1;
    if (bCountdown.none) return -1;
    return (aCountdown.days ?? 0) - (bCountdown.days ?? 0);
  });
}

export function countUntrackedApplications(applications: EnrichedApplicationRow[]): number {
  return applications.filter(isUntrackedApplication).length;
}

/**
 * Assignee options for the portfolio filter, keyed by TEAM ROW id.
 *
 * FIXED 2026-08-05, and worth stating plainly because the control looked fine
 * and did nothing. This returned `member.profile_id`, while the value it is
 * compared against, `nonprofit_grant_applications.assignee_id`, is a foreign key
 * to `nonprofit_team(id)`. The two id spaces never overlap, so picking any real
 * teammate from the filter matched ZERO applications every time. Not an empty
 * portfolio and not a broken query: a dropdown whose every non-default choice
 * was guaranteed to return nothing.
 *
 * `rosterDisplay.ts` already carries a comment explaining why no
 * `rosterByProfileId` helper exists, for exactly this reason. This function was
 * making the same mistake inline. It now keys on `member.id` and shares
 * `rosterDisplayName`, so the fallback chain cannot drift from the one the cards
 * and the timeline use.
 */
export function rosterAssigneeOptions(roster: RosterRow[]): Array<{ id: string; label: string }> {
  return roster
    .filter((member) => Boolean(member.id))
    .map((member) => ({ id: member.id as string, label: rosterDisplayName(member) }));
}
