/**
 * The fixture variant of Home's page data: every read ready and nothing recorded, for
 * previews and tests. A story overrides what it shows, for example
 * `homePageFixture({ myTasks: [task] })`, and hands it to cards with `HomePageDataValue`.
 * Pure: it loads none of the hooks the provider calls.
 */
import type { HomePageData, HomeRead } from './HomePageDataProvider';
import { weekWindow } from './homeWeek';

const READY: HomeRead = { state: 'ready', error: null };
const NAMES = ['ledger', 'myTasks', 'activity', 'grants', 'bills', 'pledges', 'events'] as const;
/** A key added to `HomePageReads` and missing here fails to compile below. */
const READS = Object.fromEntries(NAMES.map((name) => [name, READY])) as Record<
  (typeof NAMES)[number],
  HomeRead
>;

export function homePageFixture(
  overrides: Partial<HomePageData> = {},
  now = new Date(),
): HomePageData {
  return {
    nonprofitId: 'np-fixture',
    viewer: { canApprove: true },
    ledger: { approvals: [], running: [], recent: [] },
    myTasks: [],
    activity: { rows: [], hasOlder: false },
    lastVisit: { state: 'absent' },
    week: { ...weekWindow(now), items: [] },
    reads: READS,
    retry: () => undefined,
    ...overrides,
  };
}
