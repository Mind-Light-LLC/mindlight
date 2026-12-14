import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { MemoryPageDataProvider, type MemoryPageData } from '../../memoryPageData';
import { FILES_AND_UPLOADS_CARD, FUNDERS_AND_GRANTS_CARD } from './evidenceCards';
import { useFilesExpandedModel, useFundingExpandedModel } from './evidenceExpandedModels';

const downloadLibraryFileMock = vi.fn();
vi.mock('@features/files', () => ({
  useFilesLibrary: vi.fn(),
  downloadLibraryFile: (...args: unknown[]) => downloadLibraryFileMock(...args),
}));

function makeData(): MemoryPageData {
  return {
    org: { state: 'ready', value: null, retry: vi.fn() },
    programs: { state: 'ready', value: [], retry: vi.fn() },
    team: { state: 'ready', value: [], retry: vi.fn() },
    edit: vi.fn(),
    addFile: vi.fn(),
    download: { run: vi.fn(), busy: false, error: null },
    now: new Date('2026-11-16T12:00:00Z'),
  };
}

function mkCtx(
  card: ExpandedStencilContext['card'],
  visibility: 'full' | 'summary' = 'full',
): ExpandedStencilContext {
  return { card, page: card.page, visibility, orgKey: 'np-1', collapse: vi.fn(), open: vi.fn() };
}

describe('evidenceExpandedModels', () => {
  it('builds stacked bars for funding and switches lenses', () => {
    const data = makeData();
    const wrap = ({ children }: { children: ReactNode }) => (
      <MemoryPageDataProvider value={data}>{children}</MemoryPageDataProvider>
    );
    const grants = {
      state: 'ready' as const,
      value: [
        {
          id: 'g-1',
          title: 'Civic Grant',
          status: 'submitted',
          amountRequested: 80_000,
          deadline: '2026-12-01T00:00:00Z',
        },
        {
          id: 'g-2',
          title: 'Old Grant',
          status: 'declined',
          amountRequested: 20_000,
          deadline: null,
        },
      ] as never,
      retry: vi.fn(),
    };
    const { result } = renderHook(
      () => useFundingExpandedModel(mkCtx(FUNDERS_AND_GRANTS_CARD.card), grants),
      {
        wrapper: wrap,
      },
    );
    expect(result.current.graph?.kind).toBe('bars');
    act(() => {
      result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'all' });
    });
    expect(result.current.lens?.activeId).toBe('all');
    act(() => {
      result.current.handlers?.onAction?.({ actionId: 'open-grants' });
    });
    expect(data.edit).toHaveBeenCalledWith('grants');
  });

  it('lists files, downloads on action, and hides file names in summary mode', async () => {
    downloadLibraryFileMock.mockResolvedValueOnce(undefined);
    const data = makeData();
    const wrap = ({ children }: { children: ReactNode }) => (
      <MemoryPageDataProvider value={data}>{children}</MemoryPageDataProvider>
    );
    const lib = {
      grouped: {
        disciplines: [
          {
            discipline: 'governance',
            folders: [
              {
                folder: 'Root',
                items: [
                  {
                    id: 'f-1',
                    title: 'Bylaws.pdf',
                    discipline: 'governance',
                    mimeType: 'application/pdf',
                    createdAt: '2026-11-01T00:00:00Z',
                  },
                ],
              },
            ],
          },
        ],
        unfiled: [],
      } as never,
      loading: false,
      error: null,
      refresh: vi.fn(),
    };
    const { result } = renderHook(
      () => useFilesExpandedModel(mkCtx(FILES_AND_UPLOADS_CARD.card), lib),
      {
        wrapper: wrap,
      },
    );
    expect(result.current.items).toHaveLength(1);
    await act(async () => {
      await result.current.handlers?.onAction?.({ actionId: 'download', itemId: 'f-1' });
    });
    expect(downloadLibraryFileMock).toHaveBeenCalledTimes(1);

    const summary = renderHook(
      () => useFilesExpandedModel(mkCtx(FILES_AND_UPLOADS_CARD.card, 'summary'), lib),
      { wrapper: wrap },
    );
    expect(summary.result.current.items[0]?.meta).toContain('Summary view');
  });
});
