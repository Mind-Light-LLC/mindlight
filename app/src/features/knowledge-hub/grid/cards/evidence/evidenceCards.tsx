/**
 * Evidence Memory cards: Funders and grants (`funding`), Files and uploads (`files`),
 * and Results and stories (`stories`).
 */
import { useQuery } from '@tanstack/react-query';
import { FileCheck, HandCoins, Quote } from 'lucide-react';
import { intelligenceApi, missionLedger, queryWorkspaceGrants, type StructuredGrant } from '@api';
import { useWorkspace } from '@contexts/WorkspaceContext';
import {
  cardSize,
  defineCard,
  type CardModule,
  type CardState,
  type StencilView,
} from '@features/widgets';
import type { MemoryEntry } from '../../../types';
import { useMemoryPageData, type MemoryRead, type MemoryReadState } from '../../memoryPageData';
import { PROFILE_EDIT_TAB, readState } from '../core/coreCards';
import { useFilesExpandedModel, useFundingExpandedModel } from './evidenceExpandedModels';
import { useStoriesExpandedModel, type StoriesReadPayload } from './storiesExpandedModel';
import {
  PROOF_DOCS_COPY,
  filesFigureModel,
  fundingFace,
  fundingFigureModel,
  storiesFace,
  storiesFigureModel,
} from './evidenceFaces';
import { flattenGroupedLibrary, useSafeFilesLibrary } from './filesLibraryRead';

const STALE_MS = 60_000;
const wide = cardSize(2, 1);

const evidenceCard = (key: string, title: string) =>
  defineCard({ key, title, page: 'home', group: 'programs', size: { min: wide, max: wide } });

function useEvidenceNonprofitId(): string {
  const ws = useWorkspace() as { nonprofitId?: unknown; dashboardNonprofitId?: unknown };
  if (typeof ws.nonprofitId === 'string' && ws.nonprofitId.trim().length > 0) {
    return ws.nonprofitId.trim();
  }
  if (typeof ws.dashboardNonprofitId === 'string' && ws.dashboardNonprofitId.trim().length > 0) {
    return ws.dashboardNonprofitId.trim();
  }
  return '';
}

function queryReadState(
  enabled: boolean,
  q: { isPending: boolean; isError: boolean },
): MemoryReadState {
  if (!enabled) return 'ready';
  if (q.isError) return 'failed';
  return q.isPending ? 'loading' : 'ready';
}

function useGrantsRead(): MemoryRead<StructuredGrant[]> {
  const nonprofitId = useEvidenceNonprofitId();
  const enabled = nonprofitId.length > 0;
  const query = useQuery({
    queryKey: ['workspace', nonprofitId, 'memory', 'grants'],
    queryFn: async () => {
      const result = await queryWorkspaceGrants(nonprofitId);
      if (result.error) throw result.error;
      return result.data ?? [];
    },
    enabled,
    staleTime: STALE_MS,
  });
  return {
    state: queryReadState(enabled, query),
    value: query.data ?? [],
    retry: () => void query.refetch(),
  };
}

const EMPTY_STORIES: StoriesReadPayload = { aspirations: [], memories: [] };

function useStoriesRead(): MemoryRead<StoriesReadPayload> {
  const nonprofitId = useEvidenceNonprofitId();
  const enabled = nonprofitId.length > 0;
  const query = useQuery({
    queryKey: ['workspace', nonprofitId, 'memory', 'stories'],
    queryFn: async (): Promise<StoriesReadPayload> => {
      const [aspirationsResult, memoriesResult] = await Promise.all([
        missionLedger.listAspirations(nonprofitId),
        intelligenceApi.listMemoryEntries(nonprofitId, { limit: 100 }),
      ]);
      if (aspirationsResult.error) throw aspirationsResult.error;
      if (memoriesResult.error) throw memoriesResult.error;
      return {
        aspirations: aspirationsResult.data ?? [],
        memories: Array.isArray(memoriesResult.data) ? (memoriesResult.data as MemoryEntry[]) : [],
      };
    },
    enabled,
    staleTime: STALE_MS,
  });
  return {
    state: queryReadState(enabled, query),
    value: query.data ?? EMPTY_STORIES,
    retry: () => void query.refetch(),
  };
}

export const FUNDERS_AND_GRANTS_CARD: CardModule = {
  card: evidenceCard('funding', 'Funders and grants'),
  icon: HandCoins,
  popup: {
    size: 'lg',
    sentence: 'Each active grant, what you asked for, and when the next deadline is due.',
    source: 'From the Grants page.',
  },
  useCardState: () => {
    const data = useMemoryPageData();
    const grants = useGrantsRead();
    return readState(grants, fundingFace(grants.value, data.now), {
      title: 'No grants on record',
      message: 'Each active grant, what you asked for, and the next deadline show up here.',
      label: 'Open Grants',
      onClick: () => data.edit('grants'),
    });
  },
  stencil: {
    kind: 'figure',
    useModel: () => {
      const data = useMemoryPageData();
      const grants = useGrantsRead();
      return fundingFigureModel(grants.value, data.now);
    },
  },
  expanded: {
    kind: 'graph-explorer',
    shape: 'wide',
    useModel: (ctx) => {
      const grants = useGrantsRead();
      return useFundingExpandedModel(ctx, grants);
    },
  },
};

export const FILES_AND_UPLOADS_CARD: CardModule = {
  card: evidenceCard('files', 'Files and uploads'),
  icon: FileCheck,
  popup: {
    size: 'lg',
    sentence: `Photos, Excel, CSV, Word, Slides, massive and small PDFs, and your ${PROOF_DOCS_COPY}.`,
    source: 'From Files and connected platforms.',
  },
  useCardState: (): CardState => {
    const data = useMemoryPageData();
    const nonprofitId = useEvidenceNonprofitId();
    const lib = useSafeFilesLibrary(true, nonprofitId);
    if (lib.loading) return { status: 'loading' };
    if (lib.error) return { status: 'error', retry: () => void lib.refresh() };
    const items = flattenGroupedLibrary(lib.grouped);
    if (items.length === 0) {
      return {
        status: 'empty',
        title: 'No files or uploads yet',
        message: `Photos, spreadsheets, slides, and your ${PROOF_DOCS_COPY} are not uploaded yet.`,
        action: {
          label: 'Upload',
          onClick: () => (data.addFile ? data.addFile() : data.edit(PROFILE_EDIT_TAB)),
        },
      };
    }
    return { status: 'ready' };
  },
  stencil: {
    kind: 'figure',
    useModel: (view: StencilView) => {
      const nonprofitId = useEvidenceNonprofitId();
      const lib = useSafeFilesLibrary(true, nonprofitId);
      return filesFigureModel(flattenGroupedLibrary(lib.grouped), view);
    },
  },
  expanded: {
    kind: 'media-gallery',
    shape: 'wide',
    useModel: (ctx) => {
      const nonprofitId = useEvidenceNonprofitId();
      const lib = useSafeFilesLibrary(true, nonprofitId);
      return useFilesExpandedModel(ctx, lib);
    },
  },
};

/** Backwards-compatible alias for callers referencing PROOF_DOCUMENTS_CARD. */
export const PROOF_DOCUMENTS_CARD: CardModule = FILES_AND_UPLOADS_CARD;

export const RESULTS_AND_STORIES_CARD: CardModule = {
  card: evidenceCard('stories', 'Results and stories'),
  icon: Quote,
  popup: {
    size: 'lg',
    sentence: 'Outcomes you can show and saved impact stories from your team.',
    source: 'From Programs and Memory.',
  },
  useCardState: () => {
    const data = useMemoryPageData();
    const stories = useStoriesRead();
    const face = storiesFace(stories.value.aspirations, stories.value.memories);
    return readState(stories, face, {
      title: 'No results yet',
      message: 'Outcomes you can show and quotes with consent to use are not on record yet.',
      label: 'Edit in Programs',
      onClick: () => data.edit('programs'),
    });
  },
  stencil: {
    kind: 'figure',
    useModel: () => {
      const stories = useStoriesRead();
      return storiesFigureModel(stories.value.aspirations, stories.value.memories);
    },
  },
  expanded: {
    kind: 'media-gallery',
    shape: 'wide',
    useModel: (ctx) => {
      const stories = useStoriesRead();
      return useStoriesExpandedModel(ctx, stories);
    },
  },
};
