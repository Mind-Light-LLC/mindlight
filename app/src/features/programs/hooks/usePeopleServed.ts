import { useEffect, useState } from 'react';
import { programsApi } from '@api';

/** The org-wide number from public.people_served_count (trailing 30 days). */
export interface PeopleServed {
  active_people: number;
  enrollments: number;
  service_events: number;
}

/**
 * Org-wide, not per program: a person active in two programs counts once,
 * which the per-program roster cannot tell you. Restricted people are counted
 * without being disclosed (the function returns numbers, never rows).
 *
 * null until loaded, and null on failure, so the tab renders nothing rather
 * than a placeholder zero. `rosterSize` is a refetch key: the roster changing
 * is the only client-side event that can move the count.
 */
export function usePeopleServed(
  nonprofitId: string,
  isDemoMode: boolean,
  rosterSize: number,
): PeopleServed | null {
  const [served, setServed] = useState<PeopleServed | null>(null);

  useEffect(() => {
    if (isDemoMode || !nonprofitId) return undefined;
    let cancelled = false;
    programsApi
      .peopleServed(nonprofitId)
      .then(({ data }) => {
        if (cancelled || !data) return;
        setServed({
          active_people: Number(data.active_people ?? 0),
          enrollments: Number(data.enrollments ?? 0),
          service_events: Number(data.service_events ?? 0),
        });
      })
      .catch(() => {
        if (!cancelled) setServed(null);
      });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, isDemoMode, rosterSize]);

  return served;
}

/**
 * person_id -> the names of every program the person is enrolled in, org-wide.
 * This is what the per-program roster cannot show on its own: the same person
 * in Shelter and in Legal Advocacy is one row in `people`, and the roster
 * marks each row with every program that serves them. Loaded through
 * list_people, so RLS decides which people (and which enrollments) are
 * visible; an empty map on failure hides the chips rather than inventing them.
 */
export function usePersonPrograms(
  nonprofitId: string,
  isDemoMode: boolean,
  rosterSize: number,
): Map<string, string[]> {
  const [programsByPerson, setProgramsByPerson] = useState<Map<string, string[]>>(new Map());

  useEffect(() => {
    if (isDemoMode || !nonprofitId) return undefined;
    let cancelled = false;
    programsApi
      .listPeople(nonprofitId)
      .then(({ data }) => {
        if (cancelled) return;
        const next = new Map<string, string[]>();
        const people = Array.isArray(data?.people) ? data.people : [];
        for (const person of people as Array<Record<string, unknown>>) {
          const id = typeof person.id === 'string' ? person.id : null;
          if (!id) continue;
          const enrollments = Array.isArray(person.enrollments)
            ? (person.enrollments as Array<Record<string, unknown>>)
            : [];
          const names = enrollments
            .filter((e) => e.status !== 'exited' && typeof e.program_name === 'string')
            .map((e) => e.program_name as string);
          next.set(id, [...new Set(names)]);
        }
        setProgramsByPerson(next);
      })
      .catch(() => {
        if (!cancelled) setProgramsByPerson(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, isDemoMode, rosterSize]);

  return programsByPerson;
}
