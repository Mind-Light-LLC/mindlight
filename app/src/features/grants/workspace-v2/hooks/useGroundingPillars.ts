/**
 * Reads the org's grounding sources for the three Answer Studio pillars and maps
 * them (via the pure `groundingModel`) into pillars with insertable facts.
 *
 * Data access is ONLY via `@api` (React Query); this features file never imports
 * `@lib/supabaseClient`. All reads are RLS-scoped and read-only. The roster
 * (People and Capacity) is threaded in from `usePortfolioData` rather than
 * re-fetched, so a single roster read serves the whole workspace.
 */

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { missionLedger, programsApi } from '@api';
import {
  buildGroundingPillars,
  type GroundingPillar,
  type MissionLike,
  type PillarLike,
  type ProgramLike,
  type RosterMemberLike,
} from '../grant/answers/groundingModel';

export interface UseGroundingPillars {
  pillars: GroundingPillar[];
  loading: boolean;
  error: string | null;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/**
 * Read mission, pillars, and programs for the org and combine with the roster
 * to build the three grounding pillars. `roster` comes from the portfolio data
 * the workspace already holds.
 */
export function useGroundingPillars(
  nonprofitId: string | null | undefined,
  roster: RosterMemberLike[],
): UseGroundingPillars {
  const enabled = Boolean(nonprofitId);
  const id = nonprofitId ?? '';

  const missionQuery = useQuery({
    queryKey: ['grants', 'grounding', 'mission', id],
    enabled,
    staleTime: 1000 * 60 * 5,
    queryFn: async (): Promise<MissionLike | null> => {
      const { data, error } = await missionLedger.getMission(id);
      if (error) throw new Error(error.message ?? 'Could not load mission');
      return (data as MissionLike | null) ?? null;
    },
  });

  const pillarsQuery = useQuery({
    queryKey: ['grants', 'grounding', 'pillars', id],
    enabled,
    staleTime: 1000 * 60 * 5,
    queryFn: async (): Promise<PillarLike[]> => {
      const { data, error } = await missionLedger.listPillars(id);
      if (error) throw new Error(error.message ?? 'Could not load pillars');
      return asArray<PillarLike>(data);
    },
  });

  const programsQuery = useQuery({
    queryKey: ['grants', 'grounding', 'programs', id],
    enabled,
    staleTime: 1000 * 60 * 5,
    queryFn: async (): Promise<ProgramLike[]> => {
      const res = await programsApi.list(id);
      const programs = (res as { data?: { programs?: unknown } } | null)?.data?.programs;
      return Array.isArray(programs) ? (programs as ProgramLike[]) : [];
    },
  });

  const pillars = useMemo(
    () =>
      buildGroundingPillars({
        mission: missionQuery.data ?? null,
        pillars: pillarsQuery.data ?? [],
        roster: roster ?? [],
        programs: programsQuery.data ?? [],
      }),
    [missionQuery.data, pillarsQuery.data, programsQuery.data, roster],
  );

  return {
    pillars,
    loading: missionQuery.isLoading || pillarsQuery.isLoading || programsQuery.isLoading,
    error:
      (missionQuery.error as Error | null)?.message ??
      (pillarsQuery.error as Error | null)?.message ??
      (programsQuery.error as Error | null)?.message ??
      null,
  };
}
