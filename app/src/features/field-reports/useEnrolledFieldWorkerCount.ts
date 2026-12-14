import { useEffect, useState } from 'react';

import { programFieldChannelsApi, programsApi } from '@api';

/**
 * Sum of field-worker enrollments across an org's programs.
 *
 * `@api` reads enrollments per program only (`programFieldChannelsApi.list`),
 * so this walks the programs the org lists and adds their enrollments up.
 * Resolves `undefined` when any read fails: the caller must treat that as
 * unknown, never as zero (DR-006). Paused workers count as enrolled: they are
 * set up and only not routing yet, and the queue's copy speaks of who is set up.
 */
export async function countEnrolledFieldWorkers(nonprofitId: string): Promise<number | undefined> {
  try {
    const programs = await programsApi.list(nonprofitId);
    if (programs.error) return undefined;
    const rows = (programs.data?.programs ?? []) as ReadonlyArray<{ id?: unknown }>;
    const ids = rows.map((row) => row.id).filter((id): id is string => typeof id === 'string');
    const lists = await Promise.all(ids.map((id) => programFieldChannelsApi.list(id)));
    if (lists.some((res) => res.error)) return undefined;
    return lists.reduce((sum, res) => sum + res.data.length, 0);
  } catch {
    return undefined;
  }
}

/**
 * The count the review queue needs to tell "nobody is enrolled" from "the team
 * reported nothing". `undefined` while loading, with no org, and on any failed
 * read, so an unknown count never renders the not-connected state. Pass `null`
 * to leave it idle: the walk is one read per program, so callers count only
 * while the queue is on screen.
 */
export function useEnrolledFieldWorkerCount(
  nonprofitId: string | null | undefined,
): number | undefined {
  const [count, setCount] = useState<number | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    setCount(undefined);
    if (!nonprofitId) return undefined;
    void countEnrolledFieldWorkers(nonprofitId).then((next) => {
      if (!cancelled) setCount(next);
    });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  return count;
}
