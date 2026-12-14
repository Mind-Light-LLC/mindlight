/**
 * The people cards' own read (README, "Adding a card": the page's data does not hold it):
 * `programsApi.listPeople` for the open organization, made once however many of the cards
 * are placed, and folded into a `PeopleRoll` as it arrives, so the cache never holds a
 * name. A failed or unreadable answer is a failure, never an empty list.
 */
import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { programsApi } from '@api';
import type { ProgramsReadState } from '../../data/programsPageData';
import { peopleRollOf, type PeopleRoll } from './peopleRoll';

export interface PeopleRollRead {
  state: ProgramsReadState;
  /** The roll once the read is ready, else null. */
  roll: PeopleRoll | null;
  retry: () => void;
}

const STALE_MS = 60_000;

export const peopleRollKey = (nonprofitId: string) =>
  ['programs', 'cards', 'people-roll', nonprofitId] as const;

export async function fetchPeopleRoll(nonprofitId: string): Promise<PeopleRoll> {
  const result = await programsApi.listPeople(nonprofitId);
  if (result.error) throw new Error('The people in your programs could not be read.');
  const roll = peopleRollOf(result.data);
  if (!roll)
    throw new Error('The people in your programs came back in a shape this page cannot read.');
  return roll;
}

export function usePeopleRoll(nonprofitId: string): PeopleRollRead {
  const query = useQuery({
    queryKey: peopleRollKey(nonprofitId),
    queryFn: () => fetchPeopleRoll(nonprofitId),
    enabled: nonprofitId !== '',
    staleTime: STALE_MS,
    retry: false,
  });
  const { refetch } = query;
  return {
    state: query.isError ? 'failed' : query.isPending ? 'loading' : 'ready',
    roll: query.data ?? null,
    retry: () => void refetch(),
  };
}

/** Reads the people again, for after a pop-up in which someone was added or removed. */
export function useRereadPeopleRoll(nonprofitId: string): () => void {
  const client = useQueryClient();
  return useCallback(
    () => void client.invalidateQueries({ queryKey: peopleRollKey(nonprofitId) }),
    [client, nonprofitId],
  );
}
