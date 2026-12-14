import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { MemoryPageDataProvider, type MemoryPageData } from '../../memoryPageData';
import { BOARD_AND_TEAM_CARD, PROGRAMS_CARD } from './coreCards';
import { useProgramsExpandedModel, useTeamExpandedModel } from './coreRosterExpandedModels';

function makeData(over: Partial<MemoryPageData> = {}): MemoryPageData {
  return {
    org: { state: 'ready', value: null, retry: vi.fn() },
    programs: {
      state: 'ready',
      value: [
        { name: 'Harbor Stage', status: 'active', updatedAt: '2026-11-01T00:00:00Z' },
        { name: 'Summer Camp', status: 'ended', updatedAt: null },
      ],
      retry: vi.fn(),
    },
    team: {
      state: 'ready',
      value: [
        { id: 't-1', full_name: 'Rosa Tran', role: 'board_member', status: 'active' },
        { id: 't-2', full_name: 'Kai Ono', role: 'volunteer', status: 'active' },
        { id: 't-3', full_name: 'Maya Lin', role: 'admin', status: 'active' },
      ],
      retry: vi.fn(),
    },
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

describe('coreRosterExpandedModels', () => {
  it('filters programs by lens and hides names in summary visibility', () => {
    const data = makeData();
    const wrap = ({ children }: { children: ReactNode }) => (
      <MemoryPageDataProvider value={data}>{children}</MemoryPageDataProvider>
    );

    const { result } = renderHook(() => useProgramsExpandedModel(mkCtx(PROGRAMS_CARD.card)), {
      wrapper: wrap,
    });
    expect(result.current.items).toHaveLength(2);
    act(() => {
      result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'ended' });
    });
    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0]?.title).toBe('Summer Camp');

    const summary = renderHook(
      () => useProgramsExpandedModel(mkCtx(PROGRAMS_CARD.card, 'summary')),
      { wrapper: wrap },
    );
    expect(summary.result.current.items.some((i) => i.title.includes('Harbor Stage'))).toBe(false);
  });

  it('filters team roster by role lens and hides member names in summary visibility', () => {
    const data = makeData();
    const wrap = ({ children }: { children: ReactNode }) => (
      <MemoryPageDataProvider value={data}>{children}</MemoryPageDataProvider>
    );

    const ctx = mkCtx(BOARD_AND_TEAM_CARD.card);
    const { result } = renderHook(() => useTeamExpandedModel(ctx), { wrapper: wrap });
    expect(result.current.items).toHaveLength(3);
    act(() => {
      result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'board' });
    });
    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0]?.title).toBe('Rosa Tran');
    act(() => {
      result.current.handlers?.onAction?.({ actionId: 'open-team' });
    });
    expect(data.edit).toHaveBeenCalledWith('team');

    const summary = renderHook(
      () => useTeamExpandedModel(mkCtx(BOARD_AND_TEAM_CARD.card, 'summary')),
      { wrapper: wrap },
    );
    expect(summary.result.current.detail?.subtitle).toContain('Summary view');
  });
});
