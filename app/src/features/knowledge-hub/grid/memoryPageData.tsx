/**
 * One read of what the Memory page shows, shared by every card through context: the
 * organization profile, the programs, and the team. Each read carries its own state,
 * so a card whose source failed says so and the other cards still draw. The team and
 * the Download door come from the Memory window's own controller, so both surfaces
 * read and export the same way.
 */
import { createContext, useContext, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getNonprofitById, queryPrograms } from '@api';
import { useKnowledgeHubController } from '../useKnowledgeHubController';
import type { TeamMember } from '../types';
import type { MemoryOrgRow, MemoryProgram } from './memoryFaces';

export type MemoryReadState = 'loading' | 'failed' | 'ready';

export interface MemoryRead<T> {
  state: MemoryReadState;
  value: T;
  retry: () => void;
}

export interface MemoryPageData {
  org: MemoryRead<MemoryOrgRow | null>;
  programs: MemoryRead<MemoryProgram[]>;
  team: MemoryRead<TeamMember[]>;
  /** Opens the workspace page where a fact is edited, closing Memory. */
  edit: (tabId: string) => void;
  /** Opens the universal Files upload dialog. */
  addFile?: () => void;
  download: { run: () => void; busy: boolean; error: string | null };
  /** The clock the faces judge "out of date" by. */
  now: Date;
}

const STALE_MS = 60_000;

const stateOf = (q: { isPending: boolean; isError: boolean }): MemoryReadState =>
  q.isError ? 'failed' : q.isPending ? 'loading' : 'ready';

const asOrgRow = (value: unknown): MemoryOrgRow | null =>
  typeof value === 'object' && value !== null ? (value as MemoryOrgRow) : null;

type ProgramLike = { name?: unknown; status?: unknown; updatedAt?: unknown };

const asPrograms = (rows: readonly ProgramLike[]): MemoryProgram[] =>
  rows.flatMap((row): MemoryProgram[] =>
    typeof row.name === 'string' && row.name.trim()
      ? [
          {
            name: row.name.trim(),
            status: typeof row.status === 'string' ? row.status : null,
            updatedAt: typeof row.updatedAt === 'string' ? row.updatedAt : null,
          },
        ]
      : [],
  );

export function useMemoryPageReads(
  nonprofitId: string,
  edit: (tabId: string) => void,
  addFile?: () => void,
): MemoryPageData {
  const org = useQuery({
    queryKey: ['workspace', nonprofitId, 'memory', 'org'],
    queryFn: async () => asOrgRow(await getNonprofitById(nonprofitId)),
    enabled: nonprofitId.length > 0,
    staleTime: STALE_MS,
  });
  const programs = useQuery({
    queryKey: ['workspace', nonprofitId, 'memory', 'programs'],
    queryFn: async () => {
      const result = await queryPrograms(nonprofitId);
      if (result.error) throw result.error;
      return asPrograms(result.data ?? []);
    },
    enabled: nonprofitId.length > 0,
    staleTime: STALE_MS,
  });
  const hub = useKnowledgeHubController({ isOpen: true, nonprofitId });
  const teamState: MemoryReadState = hub.identityError
    ? 'failed'
    : hub.identityLoading
      ? 'loading'
      : 'ready';
  return {
    org: { state: stateOf(org), value: org.data ?? null, retry: () => void org.refetch() },
    programs: {
      state: stateOf(programs),
      value: programs.data ?? [],
      retry: () => void programs.refetch(),
    },
    team: { state: teamState, value: hub.team, retry: () => void hub.reloadIdentity() },
    edit,
    addFile,
    download: {
      run: () => void hub.handleExportBundle(),
      busy: hub.exporting,
      error: hub.exportError,
    },
    now: new Date(),
  };
}

const MemoryPageContext = createContext<MemoryPageData | null>(null);

export function MemoryPageDataProvider(p: { value: MemoryPageData; children: ReactNode }) {
  return <MemoryPageContext.Provider value={p.value}>{p.children}</MemoryPageContext.Provider>;
}

export function useMemoryPageData(): MemoryPageData {
  const value = useContext(MemoryPageContext);
  if (!value) throw new Error('Memory cards must be drawn inside MemoryPageDataProvider.');
  return value;
}
