/**
 * The applications lens's filters, and the starting views a card's pop-up opens it on.
 *
 * Three Grants cards open this lens in a pop-up: Deadlines, Saved matches and Awards. Each
 * view is the rule its card's face counts, written in the lens's own filter words, so the
 * pop-up lists exactly the rows the face counted. The Deadlines view is the rule
 * `grid/cards/deadlines/faceModels.ts` applies, and a parity test holds the two together.
 * A face for Saved matches or Awards agrees by construction when it counts
 * `applicationsInLens` with its own view.
 *
 * Pure. The lens holds the filter state; this decides which rows it shows, in what order.
 */
import {
  applicationTitle,
  isUntrackedApplication,
  type EnrichedApplicationRow,
} from './applicationDisplay';
import { resolveApplicationDeadline } from './deadlineModel';
import {
  DEFAULT_APPLICATION_FILTERS,
  filterApplications,
  type ApplicationFilterState,
} from './filterApplications';
import { isOpenStatus } from './statusModel';
import { trailStageIndex } from './trailStage';

/** The deadline chip: every row, or only rows with a deadline still to meet. */
export type ApplicationDeadlineFilter = 'all' | 'due';

/** The filter bar's own filters, plus the deadline chip the Deadlines view needs. */
export interface ApplicationsLensFilters extends ApplicationFilterState {
  deadlineFilter: ApplicationDeadlineFilter;
}

/** The cards whose pop-up opens the lens on a starting view, by their catalog key. */
export type ApplicationsLensView = 'deadlines' | 'matches' | 'awards';

const NO_FILTERS: ApplicationsLensFilters = {
  ...DEFAULT_APPLICATION_FILTERS,
  deadlineFilter: 'all',
};

/**
 * Deadlines: open applications not yet submitted, with a deadline still to meet, nearest
 * first. Saved matches: applications still being researched. Awards: awarded applications.
 */
export const APPLICATIONS_LENS_VIEWS: Readonly<
  Record<ApplicationsLensView, Readonly<ApplicationsLensFilters>>
> = {
  deadlines: { ...NO_FILTERS, deadlineFilter: 'due', sortBy: 'deadline' },
  matches: { ...NO_FILTERS, statusFilter: 'researching' },
  awards: { ...NO_FILTERS, statusFilter: 'awarded' },
};

/** The deadline chip's choices. The chip carries the noun, so the words stay short. */
export const DEADLINE_FILTER_OPTIONS: Array<{ value: ApplicationDeadlineFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'due', label: 'Still due' },
];

/** The filters with the deadline chip set to `value`. Anything unrecognised reads as `all`. */
export function withDeadlineFilter(
  filters: ApplicationsLensFilters,
  value: string,
): ApplicationsLensFilters {
  return { ...filters, deadlineFilter: value === 'due' ? 'due' : 'all' };
}

/**
 * A deadline still to meet, the rule the Deadlines face counts: open and not yet submitted
 * (a submitted grant owes nothing), with a date on record whose window did not close on work
 * nobody started (see deadlineModel.ts). Late work counts, because it is still owed.
 */
export function hasDeadlineToMeet(application: EnrichedApplicationRow, now: Date): boolean {
  if (!isOpenStatus(application.status) || trailStageIndex(application) >= 4) return false;
  const deadline = resolveApplicationDeadline(application, now);
  return !deadline.none && !deadline.windowClosed;
}

type Compare = (a: EnrichedApplicationRow, b: EnrichedApplicationRow) => number;

/** Nearest deadline first, undated last. `byTitle` settles a tie by title, as the face does. */
function nearestDeadlineFirst(now: Date, byTitle: boolean): Compare {
  const tie: Compare = (a, b) =>
    byTitle ? applicationTitle(a).localeCompare(applicationTitle(b)) : 0;
  return (a, b) => {
    const da = resolveApplicationDeadline(a, now).days;
    const db = resolveApplicationDeadline(b, now).days;
    if (da === null && db === null) return tie(a, b);
    if (da === null) return 1;
    if (db === null) return -1;
    return da - db || tie(a, b);
  };
}

/**
 * The rows the lens lists, in order.
 *
 * With no filters it is the first screen as it has always been: untitled placeholders left
 * off (unless they are all there is), nearest deadline first. With filters it is every row
 * they keep, placeholders included, because a pop-up must list every row its face counted.
 * `sortBy: 'deadline'` is the Deadlines face's order; `default` keeps the lens's own order,
 * which is also nearest deadline first.
 */
export function applicationsInLens(
  applications: EnrichedApplicationRow[],
  filters: ApplicationsLensFilters | null,
  now: Date,
): EnrichedApplicationRow[] {
  if (!filters) {
    const real = applications.filter(
      (app) => !(isUntrackedApplication(app) && applicationTitle(app) === 'Untitled application'),
    );
    const list = real.length > 0 || applications.length === 0 ? real : applications;
    return [...list].sort(nearestDeadlineFirst(now, false));
  }
  return filterApplications(applications, { ...filters, sortBy: 'default' })
    .filter((app) => filters.deadlineFilter === 'all' || hasDeadlineToMeet(app, now))
    .sort(nearestDeadlineFirst(now, filters.sortBy === 'deadline'));
}
