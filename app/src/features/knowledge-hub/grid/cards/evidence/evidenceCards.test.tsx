import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GroupedLibrary, LibraryItem } from '@api';
import {
  CardFace,
  ExpandedStencilSurface,
  type CardDefinition,
  type CardSlot,
  type CardState,
  type CardVisibility,
  type ExpandedStencilContext,
} from '@features/widgets';
import { MemoryPageDataProvider, type MemoryPageData } from '../../memoryPageData';

const mocks = vi.hoisted(() => ({
  nonprofitId: 'np-1',
  queryWorkspaceGrants: vi.fn(),
  listAspirations: vi.fn(),
  listMemoryEntries: vi.fn(),
  filesLib: {
    grouped: null as GroupedLibrary | null,
    loading: false,
    error: null as string | null,
    refresh: vi.fn(),
  },
}));

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    queryWorkspaceGrants: (...args: unknown[]) => mocks.queryWorkspaceGrants(...args),
    missionLedger: {
      ...actual.missionLedger,
      listAspirations: (...args: unknown[]) => mocks.listAspirations(...args),
    },
    intelligenceApi: {
      ...actual.intelligenceApi,
      listMemoryEntries: (...args: unknown[]) => mocks.listMemoryEntries(...args),
    },
  };
});

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ nonprofitId: mocks.nonprofitId, userRole: 'admin' }),
}));

vi.mock('./filesLibraryRead', () => ({
  flattenGroupedLibrary: (grouped: GroupedLibrary | null) =>
    grouped
      ? [
          ...grouped.disciplines.flatMap((d) => d.folders.flatMap((f) => f.items)),
          ...grouped.unfiled,
        ]
      : [],
  useSafeFilesLibrary: () => mocks.filesLib,
}));

import { FUNDERS_AND_GRANTS_CARD, PROOF_DOCUMENTS_CARD, RESULTS_AND_STORIES_CARD } from './index';
import { PROOF_DOCS_COPY } from './evidenceFaces';

function makePageData(over: Partial<MemoryPageData> = {}): MemoryPageData {
  return {
    org: { state: 'ready', value: null, retry: vi.fn() },
    programs: { state: 'ready', value: [], retry: vi.fn() },
    team: { state: 'ready', value: [], retry: vi.fn() },
    edit: vi.fn(),
    download: { run: vi.fn(), busy: false, error: null },
    now: new Date('2026-11-16T12:00:00Z'),
    ...over,
  };
}

function makeWrapper(data: MemoryPageData) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <MemoryPageDataProvider value={data}>{children}</MemoryPageDataProvider>
      </QueryClientProvider>
    );
  };
}

const slotAt = (card: CardDefinition, visibility: CardVisibility = 'full'): CardSlot => ({
  card,
  visibility,
  savedSize: card.defaultSize,
  size: card.defaultSize,
  sizeClass: '1x1',
  lifted: false,
  controls: {
    arranging: false,
    busy: null,
    handle: null,
    onNextSize: null,
    onCornerDown: null,
  },
});

const sampleFile = (over: Partial<LibraryItem> = {}): LibraryItem => ({
  id: 'workspace_file-1',
  kind: 'workspace_file',
  title: 'IRS 501c3 Letter.pdf',
  discipline: 'finances',
  folder: 'tax',
  folderLabel: 'Tax',
  createdAt: '2026-11-05T00:00:00Z',
  url: 'https://mindlight.studio/files/letter.pdf',
  mimeType: 'application/pdf',
  fileSizeBytes: 2048,
  previewable: true,
  ...over,
});

describe('evidenceCards', () => {
  beforeEach(() => {
    mocks.nonprofitId = 'np-1';
    mocks.queryWorkspaceGrants.mockReset();
    mocks.listAspirations.mockReset();
    mocks.listMemoryEntries.mockReset();
    mocks.filesLib.grouped = null;
    mocks.filesLib.loading = false;
    mocks.filesLib.error = null;
    mocks.filesLib.refresh = vi.fn().mockResolvedValue(undefined);
  });

  it('exports the three expected card keys and titles', () => {
    expect(FUNDERS_AND_GRANTS_CARD.card.key).toBe('funding');
    expect(FUNDERS_AND_GRANTS_CARD.card.title).toBe('Funders and grants');
    expect(PROOF_DOCUMENTS_CARD.card.key).toBe('files');
    expect(PROOF_DOCUMENTS_CARD.card.title).toBe('Files and uploads');
    expect(RESULTS_AND_STORIES_CARD.card.key).toBe('stories');
    expect(RESULTS_AND_STORIES_CARD.card.title).toBe('Results and stories');
  });

  it('renders Funders and grants states, face, and popup Edit door', async () => {
    const data = makePageData();
    mocks.queryWorkspaceGrants.mockResolvedValueOnce({ data: [], error: null });

    const { result: emptyHook } = renderHook(() => FUNDERS_AND_GRANTS_CARD.useCardState(), {
      wrapper: makeWrapper(data),
    });
    expect(emptyHook.current.status).toBe('loading');
    await waitFor(() => expect(emptyHook.current.status).toBe('empty'));
    const emptyState = emptyHook.current as Extract<CardState, { status: 'empty' }>;
    expect(emptyState.title).toBe('No grants on record');
    expect(emptyState.message).toContain('active grant');
    emptyState.action?.onClick();
    expect(data.edit).toHaveBeenCalledWith('grants');

    mocks.queryWorkspaceGrants.mockResolvedValueOnce({ data: null, error: new Error('down') });
    const { result: errHook } = renderHook(() => FUNDERS_AND_GRANTS_CARD.useCardState(), {
      wrapper: makeWrapper(data),
    });
    await waitFor(() => expect(errHook.current.status).toBe('error'));

    mocks.queryWorkspaceGrants.mockResolvedValue({
      data: [
        {
          id: 'g-1',
          nonprofitId: 'np-1',
          title: 'Harbor Arts Seed Grant',
          grantName: 'Harbor Arts Seed Grant',
          funderName: 'Ahmanson Foundation',
          status: 'awarded',
          amountRequested: 60_000,
          deadline: '2026-12-01T00:00:00Z',
          focusArea: null,
        },
      ],
      error: null,
    });

    const Wrapper = makeWrapper(data);
    const fundingCtx: ExpandedStencilContext = {
      card: FUNDERS_AND_GRANTS_CARD.card,
      page: FUNDERS_AND_GRANTS_CARD.card.page,
      visibility: 'full',
      orgKey: 'np-1',
      collapse: vi.fn(),
      open: vi.fn(),
    };
    render(
      <Wrapper>
        <div data-testid="funding-face">
          <CardFace module={FUNDERS_AND_GRANTS_CARD} slot={slotAt(FUNDERS_AND_GRANTS_CARD.card)} />
        </div>
        <ExpandedStencilSurface
          stencil={FUNDERS_AND_GRANTS_CARD.expanded!}
          context={fundingCtx}
          title={FUNDERS_AND_GRANTS_CARD.card.title}
          icon={FUNDERS_AND_GRANTS_CARD.icon}
          page={FUNDERS_AND_GRANTS_CARD.card.page}
          motion="settled"
        />
      </Wrapper>,
    );

    expect(FUNDERS_AND_GRANTS_CARD.stencil?.kind).toBe('figure');
    expect((await screen.findAllByText('$60,000')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('1 active grant')).toBeInTheDocument();
    expect(screen.getAllByText('Due Dec 1, 2026').length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole('button', { name: 'Open Grants' }));
    expect(data.edit).toHaveBeenCalledWith('grants');
  });

  it('handles Proof documents loading, error, ligature-guarded empty, face, summary, and popup states', async () => {
    const data = makePageData();
    const Wrapper = makeWrapper(data);

    mocks.filesLib.loading = true;
    expect(
      renderHook(() => PROOF_DOCUMENTS_CARD.useCardState(), { wrapper: Wrapper }).result.current,
    ).toEqual({
      status: 'loading',
    });

    mocks.filesLib.loading = false;
    mocks.filesLib.error = 'Failed to fetch files';
    const { result: errorHook } = renderHook(() => PROOF_DOCUMENTS_CARD.useCardState(), {
      wrapper: Wrapper,
    });
    expect(errorHook.current.status).toBe('error');
    if (errorHook.current.status === 'error') errorHook.current.retry?.();
    expect(mocks.filesLib.refresh).toHaveBeenCalledTimes(1);

    mocks.filesLib.error = null;
    mocks.filesLib.grouped = { disciplines: [], unfiled: [] };
    const { result: emptyHook } = renderHook(() => PROOF_DOCUMENTS_CARD.useCardState(), {
      wrapper: Wrapper,
    });
    expect(emptyHook.current.status).toBe('empty');
    if (emptyHook.current.status === 'empty') {
      expect(emptyHook.current.message).toBe(
        `Photos, spreadsheets, slides, and your ${PROOF_DOCS_COPY} are not uploaded yet.`,
      );
      expect(emptyHook.current.message).toContain('501(\u200cc\u200c)(3)');
      emptyHook.current.action?.onClick();
    }
    expect(data.edit).toHaveBeenCalledWith('settings:org-profile');

    mocks.filesLib.grouped = { disciplines: [], unfiled: [sampleFile({ discipline: null })] };
    expect(
      renderHook(() => PROOF_DOCUMENTS_CARD.useCardState(), { wrapper: Wrapper }).result.current,
    ).toEqual({
      status: 'ready',
    });

    const filesCtx: ExpandedStencilContext = {
      card: PROOF_DOCUMENTS_CARD.card,
      page: PROOF_DOCUMENTS_CARD.card.page,
      visibility: 'full',
      orgKey: 'np-1',
      collapse: vi.fn(),
      open: vi.fn(),
    };
    const { rerender } = render(
      <Wrapper>
        <CardFace module={PROOF_DOCUMENTS_CARD} slot={slotAt(PROOF_DOCUMENTS_CARD.card)} />
        <ExpandedStencilSurface
          stencil={PROOF_DOCUMENTS_CARD.expanded!}
          context={filesCtx}
          title={PROOF_DOCUMENTS_CARD.card.title}
          icon={PROOF_DOCUMENTS_CARD.icon}
          page={PROOF_DOCUMENTS_CARD.card.page}
          motion="settled"
        />
      </Wrapper>,
    );

    expect(PROOF_DOCUMENTS_CARD.stencil?.kind).toBe('figure');
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('file')).toBeInTheDocument();
    expect(screen.getAllByText('IRS 501c3 Letter.pdf').length).toBeGreaterThanOrEqual(2);
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }));
    expect(data.edit).toHaveBeenCalledWith('settings:org-profile');

    rerender(
      <Wrapper>
        <CardFace
          module={PROOF_DOCUMENTS_CARD}
          slot={slotAt(PROOF_DOCUMENTS_CARD.card, 'summary')}
        />
      </Wrapper>,
    );
    expect(screen.queryByText('IRS 501c3 Letter.pdf')).not.toBeInTheDocument();
    expect(screen.getByText('Files and uploads on record.')).toBeInTheDocument();
  });

  it('renders Results and stories from active outcomes and approved impact memories', async () => {
    const data = makePageData();
    mocks.listAspirations.mockResolvedValueOnce({ data: [], error: null });
    mocks.listMemoryEntries.mockResolvedValueOnce({ data: [], error: null });

    const { result: emptyHook } = renderHook(() => RESULTS_AND_STORIES_CARD.useCardState(), {
      wrapper: makeWrapper(data),
    });
    await waitFor(() => expect(emptyHook.current.status).toBe('empty'));
    if (emptyHook.current.status === 'empty') {
      expect(emptyHook.current.message).toBe(
        'Outcomes you can show and quotes with consent to use are not on record yet.',
      );
      emptyHook.current.action?.onClick();
    }
    expect(data.edit).toHaveBeenCalledWith('programs');

    mocks.listAspirations.mockResolvedValueOnce({ data: null, error: new Error('ledger down') });
    mocks.listMemoryEntries.mockResolvedValueOnce({ data: [], error: null });
    const { result: errHook } = renderHook(() => RESULTS_AND_STORIES_CARD.useCardState(), {
      wrapper: makeWrapper(data),
    });
    await waitFor(() => expect(errHook.current.status).toBe('error'));

    mocks.listAspirations.mockResolvedValue({
      data: [
        {
          id: 'a-1',
          title: 'Place 50 youth apprentices',
          description: 'Paid arts fellowships',
          metric: '50 placements per year',
          deleted_at: null,
          retired_at: null,
        },
      ],
      error: null,
    });
    mocks.listMemoryEntries.mockResolvedValue({
      data: [
        {
          id: 'm-1',
          status: 'approved',
          content: 'Success story: Maria launched a mural studio after completing the fellowship.',
        },
      ],
      error: null,
    });

    const Wrapper = makeWrapper(data);
    const storiesCtx: ExpandedStencilContext = {
      card: RESULTS_AND_STORIES_CARD.card,
      page: RESULTS_AND_STORIES_CARD.card.page,
      visibility: 'full',
      orgKey: 'np-1',
      collapse: vi.fn(),
      open: vi.fn(),
    };
    render(
      <Wrapper>
        <CardFace module={RESULTS_AND_STORIES_CARD} slot={slotAt(RESULTS_AND_STORIES_CARD.card)} />
        <ExpandedStencilSurface
          stencil={RESULTS_AND_STORIES_CARD.expanded!}
          context={storiesCtx}
          title={RESULTS_AND_STORIES_CARD.card.title}
          icon={RESULTS_AND_STORIES_CARD.icon}
          page={RESULTS_AND_STORIES_CARD.card.page}
          motion="settled"
        />
      </Wrapper>,
    );

    expect(RESULTS_AND_STORIES_CARD.stencil?.kind).toBe('figure');
    expect((await screen.findAllByText('1 outcome · 1 saved story')).length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('results')).toBeInTheDocument();
    expect(screen.getByText('50 placements per year')).toBeInTheDocument();
    expect(mocks.listMemoryEntries).toHaveBeenCalledWith('np-1', { limit: 100 });
    fireEvent.click(screen.getByRole('button', { name: 'Edit in Programs' }));
    expect(data.edit).toHaveBeenCalledWith('programs');
  });

  it('settles cleanly as empty when workspace nonprofitId is absent', () => {
    mocks.nonprofitId = '';
    const Wrapper = makeWrapper(makePageData());
    expect(
      renderHook(() => FUNDERS_AND_GRANTS_CARD.useCardState(), { wrapper: Wrapper }).result.current
        .status,
    ).toBe('empty');
    expect(
      renderHook(() => RESULTS_AND_STORIES_CARD.useCardState(), { wrapper: Wrapper }).result.current
        .status,
    ).toBe('empty');
  });
});
