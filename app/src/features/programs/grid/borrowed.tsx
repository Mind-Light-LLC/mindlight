/**
 * What another page borrows from Programs (pages.md: Home borrows `enrolled`), reached
 * through `loadProgramsBorrowedCards` in the feature barrel and loaded with the page
 * that borrows it. The module list is the same module the Programs page lists; the data
 * behind it is one narrow read of the programs, with the active count absent until the
 * server holds it, so a borrowing page never carries today's Programs hooks or bodies.
 */
import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { programsApi } from '@api';
import type { CardModule } from '@features/widgets';
import { enrolledCard } from './cards/core/enrolledCard';
import { ProgramsPageDataValue } from './data/programsPageContext';
import {
  cardPrograms,
  readOf,
  type ProgramsPageData,
  type ProgramsPageProgram,
} from './data/programsPageData';

const BORROWED_STALE_MS = 60_000;
const NO_PROGRAMS: ProgramsPageProgram[] = [];

/** Today's rule for the internal corpus rows the Programs tab never shows, restated. */
function isDisplayable(program: ProgramsPageProgram): boolean {
  const name = program.name.trim().toLowerCase();
  const description = typeof program.description === 'string' ? program.description : '';
  return !name.startsWith('[synthetic profile]') && !/do not display in product/i.test(description);
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message ? message : 'Could not load your programs.';
}

/**
 * The narrow read a borrowing page makes: the organization's programs and nothing else.
 * Every other field is empty and claims nothing, and `bodies` is null, so a borrowed
 * card's pop-up offers the door to the Programs page instead of a tab body.
 */
export function useProgramsBorrowedData(nonprofitId: string): ProgramsPageData {
  const enabled = nonprofitId.length > 0;
  const query = useQuery({
    queryKey: ['programs', 'cards', 'borrowed', nonprofitId],
    queryFn: async () => {
      const result = await programsApi.list(nonprofitId);
      if (result.error) throw new Error(messageOf(result.error));
      return cardPrograms(result.data?.programs).filter(isDisplayable);
    },
    enabled,
    staleTime: BORROWED_STALE_MS,
    retry: 1,
  });
  const programs = query.data ?? NO_PROGRAMS;
  const read = readOf(enabled && query.isPending, query.isError ? messageOf(query.error) : null);
  const { refetch } = query;
  return useMemo<ProgramsPageData>(() => {
    const ready = readOf(false, null);
    return {
      nonprofitId,
      programs,
      campaigns: [],
      roster: [],
      mappedProgramIds: new Set(),
      peopleServed: null,
      activeEnrollment: null,
      fieldReports: { proposals: [], count: 0, photographedCount: 0 },
      financials: {},
      reads: { programs: read, fieldReports: ready, financials: ready },
      bodies: null,
      retry: () => {
        void refetch();
      },
    };
  }, [nonprofitId, programs, read, refetch]);
}

export interface ProgramsBorrowedDataProps {
  nonprofitId: string;
  children: ReactNode;
}

/** Mount above the borrowing page's grid, so the borrowed cards read their data. */
export function ProgramsBorrowedData({ nonprofitId, children }: ProgramsBorrowedDataProps) {
  const value = useProgramsBorrowedData(nonprofitId);
  return <ProgramsPageDataValue value={value}>{children}</ProgramsPageDataValue>;
}

export interface ProgramsBorrowedCards {
  /** The modules another page may list in its registry: `enrolled`. */
  cards: readonly CardModule[];
  /** The provider that feeds them, to mount above the borrowing page's grid. */
  Data: typeof ProgramsBorrowedData;
  /** The read behind `Data`, for a page that fills the value itself. */
  useData: typeof useProgramsBorrowedData;
}

export function programsBorrowedCards(): ProgramsBorrowedCards {
  return { cards: [enrolledCard], Data: ProgramsBorrowedData, useData: useProgramsBorrowedData };
}
