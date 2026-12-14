/**
 * One read for every card on the Grants card page. The provider calls today's hooks once
 * (the portfolio, org milestones, the Answer Library and who may sign off) and cards read
 * the result through `useGrantsPageData`. Nothing here writes. React Query shares the
 * portfolio and milestone reads with the rest of the Grants workspace, so they are not
 * fetched twice.
 */
import React, { createContext, useContext } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { grantsApi, type GrantApplicationMilestone } from '@api';
import { queryKeys } from '@lib/queryKeys';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useAllGrantMilestones } from '../../hooks/useAllGrantMilestones';
import {
  usePortfolioData,
  type EnrichedApplicationRow,
  type PortfolioData,
  type RosterRow,
} from '../../workspace-v2/hooks/usePortfolioData';
import {
  grantAnswerEntries,
  partitionLibrary,
  type AnswerLibraryEntry,
} from '../../workspace-v2/portfolio/answerLibraryModel';
import { canSignOff } from '../../workspace-v2/grant/review/reviewerPermission';

/** Where one read stands. A card draws loading, could not load (with retry), or its data. */
export type GrantsReadState = 'loading' | 'failed' | 'ready';

export interface GrantsRead {
  state: GrantsReadState;
  /** The read's own message, when it failed. */
  error: string | null;
}

export interface GrantsPageReads {
  /** Every card that counts applications waits on this one. */
  applications: GrantsRead;
  /** Failed means an owner is unknown, which is not the same as unassigned. */
  roster: GrantsRead;
  milestones: GrantsRead;
  library: GrantsRead;
}

/** The Answer Library, split as the library lens splits it. */
export interface GrantsAnswerLibrary {
  /** Answers Phil may reuse now, newest first. A `reuseCount` of 0 can mean none recorded. */
  current: AnswerLibraryEntry[];
  /** Retired or replaced answers. */
  history: AnswerLibraryEntry[];
}

export interface GrantsPageData {
  nonprofitId: string;
  /** Every application, joined to its opportunity's title, funder and deadline. */
  applications: EnrichedApplicationRow[];
  /** Team rows. An application's `assignee_id` is a team row id, so use `rosterByTeamId`. */
  roster: RosterRow[];
  /** Every milestone on every application, with or without a due date. */
  milestones: GrantApplicationMilestone[];
  library: GrantsAnswerLibrary;
  /** Advisory, exactly as today: leadership may record a sign-off. RLS stays the authority. */
  viewer: { canSignOff: boolean };
  reads: GrantsPageReads;
  /** Today's portfolio read, whole, for pop-ups that reuse today's tab bodies. */
  portfolio: PortfolioData;
  /** Reads every source again, for a card's retry. */
  retry: () => void;
}

const EMPTY_LIBRARY: GrantsAnswerLibrary = { current: [], history: [] };
const LIBRARY_STALE_MS = 1000 * 60 * 5;

function readOf(loading: boolean, error: string | null): GrantsRead {
  if (error) return { state: 'failed', error };
  return { state: loading ? 'loading' : 'ready', error: null };
}

/**
 * The library lens's own hook carries toasts, a confirm dialog and mutations outside React
 * Query, so a face cannot mount it. This reads the same rows and runs the lens's parse.
 */
function useAnswerLibraryRead(nonprofitId: string) {
  return useQuery({
    // Under `grants`, so invalidating the Grants root refreshes this too.
    queryKey: ['grants', 'answer-library', nonprofitId],
    queryFn: async (): Promise<GrantsAnswerLibrary> => {
      const { data, error } = await grantsApi.listKnowledgeBase(nonprofitId);
      if (error) throw new Error('Could not read the Answer Library.');
      return partitionLibrary(grantAnswerEntries(data));
    },
    enabled: Boolean(nonprofitId),
    staleTime: LIBRARY_STALE_MS,
  });
}

const GrantsPageDataContext = createContext<GrantsPageData | null>(null);

interface ProviderProps {
  /** The open organization. The page mounts only when there is one. */
  nonprofitId: string;
  children: React.ReactNode;
}

export function GrantsPageDataProvider({ nonprofitId, children }: ProviderProps) {
  const portfolio = usePortfolioData(nonprofitId);
  const milestones = useAllGrantMilestones(nonprofitId);
  const library = useAnswerLibraryRead(nonprofitId);
  const queryClient = useQueryClient();
  const { isAdminOrFounder } = useWorkspace();

  const value: GrantsPageData = {
    nonprofitId,
    applications: portfolio.applications,
    roster: portfolio.roster,
    milestones: milestones.milestones,
    library: library.data ?? EMPTY_LIBRARY,
    viewer: { canSignOff: canSignOff(isAdminOrFounder === true) },
    reads: {
      // The portfolio hook folds its three reads into one `loading`, so a card waits for
      // all three to settle. Each failure stays its own.
      applications: readOf(portfolio.loading, portfolio.applicationsError),
      roster: readOf(portfolio.loading, portfolio.rosterError),
      milestones: readOf(milestones.loading, milestones.error?.message ?? null),
      library: readOf(library.isLoading, library.error?.message ?? null),
    },
    portfolio,
    retry: () => {
      portfolio.refetch();
      void library.refetch();
      void queryClient.invalidateQueries({ queryKey: queryKeys.grants.allMilestones(nonprofitId) });
    },
  };
  return <GrantsPageDataValue value={value}>{children}</GrantsPageDataValue>;
}

interface ValueProps {
  value: GrantsPageData;
  children: React.ReactNode;
}

/** Hands cards a value built elsewhere: a test fixture, a preview, or a page that borrows a card. */
export function GrantsPageDataValue({ value, children }: ValueProps) {
  return <GrantsPageDataContext.Provider value={value}>{children}</GrantsPageDataContext.Provider>;
}

/** What every Grants card reads. Throws outside a provider, which is a wiring mistake. */
export function useGrantsPageData(): GrantsPageData {
  const value = useContext(GrantsPageDataContext);
  if (!value) throw new Error('useGrantsPageData needs a GrantsPageDataProvider above it.');
  return value;
}
