/**
 * One read for every card Home owns (grid/README.md): Phil's ledger (what waits on the
 * viewer, what Phil ran), the tasks teammates gave the viewer, the activity feed, and this
 * week's dated items from every page, each read once. Cards read the result through
 * `useHomePageData` and never fetch. Nothing here writes. Borrowed cards never read it.
 */
import React, { createContext, useContext, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  eventsApi,
  financialsApi,
  grantsApi,
  listDonorPledges,
  listMemberTasksAssignedToMe,
  orgActivityApi,
  type NonprofitMemberTaskRow,
  type OrgActivityRow,
  type PledgeWithInstallments,
} from '@api';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useAgentTaskLedger, type AgentTaskRecord } from '@features/agent-tasks';
import { queryKeys } from '@lib/queryKeys';
import { buildHomeWeek, isoDay, type HomeWeek } from './homeWeek';

/** Where one read stands. A card draws loading, could not load (with retry), or its data. */
export interface HomeRead {
  state: 'loading' | 'failed' | 'ready';
  /** The read's own message, when it failed. A face says it in its own words. */
  error: string | null;
}

/** One state per source, so one failing leaves the others standing. */
export interface HomePageReads {
  /** Phil's drafts and runs: `waiting` and `phil`. */
  ledger: HomeRead;
  /** Tasks teammates gave the viewer: `waiting`, and dated in `week`. */
  myTasks: HomeRead;
  /** The feed `since` cuts at the last visit. */
  activity: HomeRead;
  grants: HomeRead;
  bills: HomeRead;
  pledges: HomeRead;
  events: HomeRead;
}

/**
 * The viewer's last visit, from the visits read `card-grid-db-reads` adds. `absent` until it
 * lands, which a face reads as "not recorded yet". `at` is null on a first visit.
 */
export type HomeLastVisit =
  | { state: 'absent' }
  | { state: 'loading' }
  | { state: 'failed'; error: string }
  | { state: 'ready'; at: string | null };

/** Phil's ledger, grouped as its pop-up, `TasksSurface`, groups it. */
export interface HomeLedger {
  /** Drafts awaiting a decision. `canDecide` and `canRedraft` say whether this viewer may. */
  approvals: AgentTaskRecord[];
  running: AgentTaskRecord[];
  /** Done, failed, declined and cancelled, most recently resolved first. */
  recent: AgentTaskRecord[];
}

/** The newest page of the feed, newest first. `hasOlder`: more rows exist past it. */
export interface HomeActivity {
  rows: OrgActivityRow[];
  hasOlder: boolean;
}

export interface HomePageData {
  nonprofitId: string;
  /** Advisory, as on Today: leadership may decide Phil's drafts. The server stays the gate. */
  viewer: { canApprove: boolean };
  ledger: HomeLedger;
  /** Every task a teammate gave the viewer, open or closed, newest first. */
  myTasks: NonprofitMemberTaskRow[];
  activity: HomeActivity;
  lastVisit: HomeLastVisit;
  week: HomeWeek;
  reads: HomePageReads;
  /** Reads every source again, for a card's retry. */
  retry: () => void;
}

/** The grid's `CardSizeClass`, restated until `@features/widgets` exports the grid. */
export type FaceSize = '1x1' | 'wide' | 'tall' | 'large';

/** The number on a face and the words after it, so only the number animates. */
export interface FaceFigure {
  value: number;
  unit: string;
}

/** Every face is loading, could not load (the frame offers retry), empty, or ready. */
export type FaceModel<Ready> =
  | { state: 'loading' }
  | { state: 'failed'; sentence: string }
  | { state: 'empty'; sentence: string }
  | ({ state: 'ready' } & Ready);

const STALE_MS = 60_000;
const APPLICATIONS_STALE_MS = 5 * 60_000; // the Grants board's own, on the same key
const ACTIVITY_PAGE = 50; // org-activity-list caps a page at 50
const ABSENT: HomeLastVisit = { state: 'absent' };
const NO_ACTIVITY: HomeActivity = { rows: [], hasOlder: false };

type ApiRead = PromiseLike<{ data?: unknown; error?: unknown }>;

/** One `@api` list read: its rows, or a thrown error so the query is marked failed. */
async function rowsOf<T>(read: ApiRead, what: string): Promise<T[]> {
  const { data, error } = await read;
  if (error) throw new Error(`Could not read ${what}.`);
  return Array.isArray(data) ? (data as T[]) : [];
}

async function readActivity(nonprofitId: string): Promise<HomeActivity> {
  const result = await orgActivityApi.listOrgActivity({ nonprofitId, limit: ACTIVITY_PAGE });
  if (result.error) throw new Error('Could not read recent activity.');
  return { rows: result.data?.rows ?? [], hasOlder: Boolean(result.data?.nextCursor) };
}

function readOf(query: { isError: boolean; isPending: boolean; error: Error | null }): HomeRead {
  if (query.isError) return { state: 'failed', error: query.error?.message ?? 'The read failed.' };
  return { state: query.isPending ? 'loading' : 'ready', error: null };
}

function homeKey(name: string, nonprofitId: string, ...more: string[]): string[] {
  return ['home', 'card-grid', name, nonprofitId, ...more];
}

const HomePageDataContext = createContext<HomePageData | null>(null);

interface ProviderProps {
  /** The open organization. The page mounts only when there is one. */
  nonprofitId: string;
  /** The viewer's last visit, once the visits read exists. Left out, it is absent. */
  lastVisit?: HomeLastVisit;
  /** Pins the clock in tests and previews. Left out, the week starts today. */
  now?: Date;
  children: React.ReactNode;
}

export function HomePageDataProvider({
  nonprofitId,
  lastVisit = ABSENT,
  now,
  children,
}: ProviderProps) {
  const canApprove = useWorkspace().isAdminOrFounder === true;
  // Today's own call, so the ledger's cache is shared with the orbs and nothing reads twice.
  const ledger = useAgentTaskLedger(nonprofitId, canApprove);
  const clock = now ?? new Date();
  const dayStart = new Date(clock.getFullYear(), clock.getMonth(), clock.getDate());
  const dayStartMs = dayStart.getTime();
  const shared = { enabled: nonprofitId.length > 0, staleTime: STALE_MS };

  const myTasks = useQuery({
    queryKey: homeKey('my-tasks', nonprofitId),
    queryFn: () => rowsOf<NonprofitMemberTaskRow>(listMemberTasksAssignedToMe(nonprofitId), 'your tasks'),
    ...shared,
  });
  const activity = useQuery({
    queryKey: homeKey('activity', nonprofitId),
    queryFn: () => readActivity(nonprofitId),
    ...shared,
  });
  // The Grants board's key and read, so Home and Grants share one cache entry of one shape.
  const grants = useQuery({
    queryKey: queryKeys.grants.applications(nonprofitId),
    queryFn: () => rowsOf<unknown>(grantsApi.listApplicationsEnriched(nonprofitId), 'grants'),
    ...shared,
    staleTime: APPLICATIONS_STALE_MS,
  });
  const bills = useQuery({
    queryKey: homeKey('bills', nonprofitId),
    queryFn: () => rowsOf<unknown>(financialsApi.listInvoices(nonprofitId), 'bills'),
    ...shared,
  });
  const pledges = useQuery({
    queryKey: homeKey('pledges', nonprofitId),
    queryFn: () => rowsOf<PledgeWithInstallments>(listDonorPledges(nonprofitId), 'pledges'),
    ...shared,
  });
  const events = useQuery({
    queryKey: homeKey('events', nonprofitId, isoDay(dayStart)),
    queryFn: () =>
      rowsOf<unknown>(eventsApi.listUpcomingForInbox(nonprofitId, dayStart.toISOString()), 'events'),
    ...shared,
  });

  // Keyed on the day, not the render, so the week moves at midnight and not on every paint.
  const week = useMemo(() => {
    const sources = { applications: grants.data ?? [], bills: bills.data ?? [] };
    const more = { pledges: pledges.data ?? [], events: events.data ?? [], tasks: myTasks.data ?? [] };
    return buildHomeWeek({ ...sources, ...more }, new Date(dayStartMs));
  }, [grants.data, bills.data, pledges.data, events.data, myTasks.data, dayStartMs]);

  const value: HomePageData = {
    nonprofitId,
    viewer: { canApprove },
    ledger: { approvals: ledger.needsApproval, running: ledger.running, recent: ledger.recent },
    myTasks: myTasks.data ?? [],
    activity: activity.data ?? NO_ACTIVITY,
    lastVisit,
    week,
    reads: {
      ledger: ledger.error
        ? { state: 'failed', error: "Could not read Phil's work." }
        : { state: ledger.loading ? 'loading' : 'ready', error: null },
      myTasks: readOf(myTasks),
      activity: readOf(activity),
      grants: readOf(grants),
      bills: readOf(bills),
      pledges: readOf(pledges),
      events: readOf(events),
    },
    retry: () => {
      ledger.refetch();
      for (const query of [myTasks, activity, grants, bills, pledges, events]) void query.refetch();
    },
  };
  return <HomePageDataValue value={value}>{children}</HomePageDataValue>;
}

interface ValueProps {
  value: HomePageData;
  children: React.ReactNode;
}

/** Hands cards a value built elsewhere: a test, a preview, or a page that borrows a card. */
export function HomePageDataValue({ value, children }: ValueProps) {
  return <HomePageDataContext.Provider value={value}>{children}</HomePageDataContext.Provider>;
}

/** What every Home card reads. Throws outside a provider, which is a wiring mistake. */
export function useHomePageData(): HomePageData {
  const value = useContext(HomePageDataContext);
  if (!value) throw new Error('useHomePageData needs a HomePageDataProvider above it.');
  return value;
}
