import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { MemoryPageDataProvider, type MemoryPageData } from '../../memoryPageData';
import { WHO_WE_ARE_CARD, YEARLY_NUMBERS_CARD } from './coreCards';
import { useWhoExpandedModel, useYearlyExpandedModel } from './coreExpandedModels';

function makeData(over: Partial<MemoryPageData> = {}): MemoryPageData {
  return {
    org: {
      state: 'ready',
      value: {
        mission_statement: 'Youth arts',
        ein: '990202611',
        founded_year: 2015,
        city: 'Oakland',
        state: 'CA',
        category: 'Arts',
        annual_revenue: 600_000,
        annual_expenses: 480_000,
        people_served_annually: 1_200,
        fiscal_year: 2025,
        updated_at: '2026-11-01T00:00:00Z',
      },
      retry: vi.fn(),
    },
    programs: { state: 'ready', value: [], retry: vi.fn() },
    team: { state: 'ready', value: [], retry: vi.fn() },
    edit: vi.fn(),
    download: { run: vi.fn(), busy: false, error: null },
    now: new Date('2026-11-16T12:00:00Z'),
    ...over,
  };
}

function mkCtx(
  card: ExpandedStencilContext['card'],
  visibility: 'full' | 'summary' = 'full',
): ExpandedStencilContext {
  return { card, page: card.page, visibility, orgKey: 'np-1', collapse: vi.fn(), open: vi.fn() };
}

describe('coreExpandedModels', () => {
  it('handles loading, failed, summary, and full states for Who we are', () => {
    const wrap =
      (data: MemoryPageData) =>
      ({ children }: { children: ReactNode }) => (
        <MemoryPageDataProvider value={data}>{children}</MemoryPageDataProvider>
      );

    const loading = renderHook(() => useWhoExpandedModel(mkCtx(WHO_WE_ARE_CARD.card)), {
      wrapper: wrap(makeData({ org: { state: 'loading', value: null, retry: vi.fn() } })),
    });
    expect(loading.result.current.loading).toBe(true);

    const failed = renderHook(() => useWhoExpandedModel(mkCtx(WHO_WE_ARE_CARD.card)), {
      wrapper: wrap(makeData({ org: { state: 'failed', value: null, retry: vi.fn() } })),
    });
    expect(failed.result.current.error).toBeTruthy();

    const data = makeData();
    const ctx = mkCtx(WHO_WE_ARE_CARD.card, 'summary');
    const summary = renderHook(() => useWhoExpandedModel(ctx), { wrapper: wrap(data) });
    expect(summary.result.current.detail?.subtitle).toContain('Summary view');

    const fullCtx = mkCtx(WHO_WE_ARE_CARD.card, 'full');
    const full = renderHook(() => useWhoExpandedModel(fullCtx), { wrapper: wrap(data) });
    expect(full.result.current.items).toHaveLength(5);
    act(() => {
      full.result.current.handlers?.onAction?.({ actionId: 'edit-profile' });
    });
    expect(data.edit).toHaveBeenCalledWith('settings:org-profile');
    expect(fullCtx.collapse).toHaveBeenCalledTimes(1);
  });

  it('handles loading, failed, lens switching, and edit action for Yearly numbers', () => {
    const wrap =
      (data: MemoryPageData) =>
      ({ children }: { children: ReactNode }) => (
        <MemoryPageDataProvider value={data}>{children}</MemoryPageDataProvider>
      );

    const loading = renderHook(() => useYearlyExpandedModel(mkCtx(YEARLY_NUMBERS_CARD.card)), {
      wrapper: wrap(makeData({ org: { state: 'loading', value: null, retry: vi.fn() } })),
    });
    expect(loading.result.current.loading).toBe(true);

    const failed = renderHook(() => useYearlyExpandedModel(mkCtx(YEARLY_NUMBERS_CARD.card)), {
      wrapper: wrap(makeData({ org: { state: 'failed', value: null, retry: vi.fn() } })),
    });
    expect(failed.result.current.error).toBeTruthy();

    const data = makeData();
    const ctx = mkCtx(YEARLY_NUMBERS_CARD.card);
    const { result } = renderHook(() => useYearlyExpandedModel(ctx), { wrapper: wrap(data) });
    expect(result.current.graph?.kind).toBe('bars');
    act(() => {
      result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'financial' });
    });
    expect(result.current.lens?.activeId).toBe('financial');
    act(() => {
      result.current.handlers?.onAction?.({ actionId: 'edit-profile' });
    });
    expect(data.edit).toHaveBeenCalledWith('settings:org-profile');
  });
});
