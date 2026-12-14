import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { MemoryPageDataProvider, type MemoryPageData } from '../../memoryPageData';
import { RESULTS_AND_STORIES_CARD } from './evidenceCards';
import { useStoriesExpandedModel } from './storiesExpandedModel';

function makeData(): MemoryPageData {
  return {
    org: { state: 'ready', value: null, retry: vi.fn() },
    programs: { state: 'ready', value: [], retry: vi.fn() },
    team: { state: 'ready', value: [], retry: vi.fn() },
    edit: vi.fn(),
    download: { run: vi.fn(), busy: false, error: null },
    now: new Date('2026-11-16T12:00:00Z'),
  };
}

function mkCtx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: RESULTS_AND_STORIES_CARD.card,
    page: RESULTS_AND_STORIES_CARD.card.page,
    visibility,
    orgKey: 'np-1',
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('storiesExpandedModel', () => {
  it('filters outcomes vs saved stories and hides quotes in summary mode', () => {
    const data = makeData();
    const wrap = ({ children }: { children: ReactNode }) => (
      <MemoryPageDataProvider value={data}>{children}</MemoryPageDataProvider>
    );
    const stories = {
      state: 'ready' as const,
      value: {
        aspirations: [
          {
            id: 'a-1',
            title: 'Youth placements',
            metric: '50 placed',
            description: 'Paid',
            deleted_at: null,
            retired_at: null,
          },
        ] as never,
        memories: [
          {
            id: 'm-1',
            status: 'approved',
            content: 'Success story: Maria launched a studio.',
            structured_payload: { facet: 'impact' },
          },
        ] as never,
      },
      retry: vi.fn(),
    };

    const { result } = renderHook(() => useStoriesExpandedModel(mkCtx('full'), stories), {
      wrapper: wrap,
    });
    expect(result.current.items).toHaveLength(2);
    act(() => {
      result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'stories' });
    });
    expect(result.current.items).toHaveLength(1);
    act(() => {
      result.current.handlers?.onAction?.({ actionId: 'open-programs' });
    });
    expect(data.edit).toHaveBeenCalledWith('programs');

    const summary = renderHook(() => useStoriesExpandedModel(mkCtx('summary'), stories), {
      wrapper: wrap,
    });
    expect(summary.result.current.items.some((i) => i.title.includes('Maria'))).toBe(false);
  });
});
