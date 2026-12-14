/**
 * Portfolio data hook: reads the org's grant applications, roster, and member
 * tasks through `@api` (React Query). All reads are RLS-scoped and read-only;
 * nothing here writes. Consumed by the Portfolio and People screens.
 */

import { useQuery } from '@tanstack/react-query';
import { grantsApi, teamApi, memberTasksApi, type NonprofitMemberTaskRow } from '@api';
import { queryKeys } from '@lib/queryKeys';
import type { Database } from '@/types/supabase';
import type { EnrichedApplicationRow } from '../portfolio/applicationDisplay';
import type { RuledOutRow } from '../../discovery/ruledOutModel';

export type { EnrichedApplicationRow };

export type ApplicationRow = Database['public']['Tables']['nonprofit_grant_applications']['Row'];
export type TeamMemberRow = Database['public']['Tables']['nonprofit_team']['Row'];

/** Profile fields the roster select joins in (`profiles_public`). */
interface JoinedProfile {
  display_name?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
}

/** Roster row with the joined public profile the team select returns. */
export type RosterRow = TeamMemberRow & {
  full_name?: string | null;
  profiles?: JoinedProfile | null;
};

export interface PortfolioData {
  applications: EnrichedApplicationRow[];
  /**
   * The most recent discovery scan's ruled-out rows: what the eligibility screen
   * excluded, and the sentence naming each disqualifier.
   *
   * DECLARED HERE, NOT YET PRODUCED. `grant_live_scan` already computes this
   * (`buildDiscoveryLadder` returns `{ primary, parallel, ruledOut }` with a
   * written sentence and a web citation per exclusion), but the whole ladder is
   * currently rendered inside a Phil chat turn and nothing persists it, so there
   * is no read for this hook to make. The consuming surface is built and mounted;
   * it renders nothing while this is empty, which is the honest state rather than
   * a placeholder implying a screen ran.
   *
   * Undefined and empty mean the same thing to every consumer: nothing to explain.
   */
  ruledOut?: RuledOutRow[];
  roster: RosterRow[];
  memberTasks: NonprofitMemberTaskRow[];
  loading: boolean;
  /** First error across all three reads, for the screen-level banner. */
  error: string | null;
  /**
   * The applications read specifically failed. `applications` is then an empty
   * array that means "we could not ask", not "this org has no grants", and no
   * surface may render its empty state off the back of it.
   */
  applicationsError: string | null;
  /**
   * The roster read specifically failed. Every grant then fails to resolve to a
   * roster row, so anything grouping by owner must say the owner is UNKNOWN
   * rather than that the grant has none. See `buildTimelineBands`, which falls
   * back to the Unassigned band whenever the join misses.
   */
  rosterError: string | null;
  refetch: () => void;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/** Read the org applications, roster, and member tasks for the Portfolio. */
export function usePortfolioData(nonprofitId: string | null | undefined): PortfolioData {
  const enabled = Boolean(nonprofitId);
  const id = nonprofitId ?? '';

  const applicationsQuery = useQuery({
    queryKey: queryKeys.grants.applications(id),
    queryFn: async () => {
      const { data, error } = await grantsApi.listApplicationsEnriched(id);
      if (error) throw error;
      return asArray<EnrichedApplicationRow>(data);
    },
    enabled,
    staleTime: 1000 * 60 * 5,
  });

  const rosterQuery = useQuery({
    queryKey: queryKeys.team.list(id),
    queryFn: async () => {
      const { data, error } = await teamApi.list(id);
      if (error) throw error;
      return asArray<RosterRow>(data);
    },
    enabled,
    staleTime: 1000 * 60 * 5,
  });

  const tasksQuery = useQuery({
    queryKey: ['grants', 'memberTasks', id],
    queryFn: async () => {
      const { data, error } = await memberTasksApi.listForNonprofit(id);
      if (error) throw new Error(error.message);
      return data;
    },
    enabled,
    staleTime: 1000 * 60 * 5,
  });

  const loading = applicationsQuery.isLoading || rosterQuery.isLoading || tasksQuery.isLoading;
  // Kept per-read as well as folded, because the three failures are not
  // interchangeable downstream: a failed applications read means the board has
  // nothing to show, while a failed roster read means it has grants it cannot
  // attribute. Collapsing both into one string is what let the Timeline board
  // report a read failure as "no grant has an owner yet".
  const applicationsError = (applicationsQuery.error as Error | null)?.message ?? null;
  const rosterError = (rosterQuery.error as Error | null)?.message ?? null;
  const error =
    applicationsError ?? rosterError ?? (tasksQuery.error as Error | null)?.message ?? null;

  return {
    applications: applicationsQuery.data ?? [],
    roster: rosterQuery.data ?? [],
    memberTasks: tasksQuery.data ?? [],
    loading,
    error,
    applicationsError,
    rosterError,
    refetch: () => {
      void applicationsQuery.refetch();
      void rosterQuery.refetch();
      void tasksQuery.refetch();
    },
  };
}
