// @vitest-environment jsdom
import React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import type {
  EnrichedApplicationRow,
  PortfolioData,
} from '../../../workspace-v2/hooks/usePortfolioData';
import { GrantsPageDataValue, type GrantsPageData } from '../../data/GrantsPageDataProvider';
import { GrantsOpenLinkProvider } from '../../openLink';
import { awardsCard } from './awardsCard';
import { useAwardsExpandedModel } from './awardsExpanded';

const READY = { state: 'ready', error: null } as const;

function makeData(): GrantsPageData {
  const applications = [
    {
      id: 'aw-1',
      nonprofit_id: 'np-1',
      grant_opportunity_id: 'opp-1',
      status: 'awarded',
      amount_awarded: 120_000,
      notes: 'Program Restricted',
      grant_opportunity: { title: 'Youth Futures Grant', funder_name: 'Bay Fund', deadline: null },
    } as EnrichedApplicationRow,
  ];
  return {
    nonprofitId: 'np-1',
    applications,
    roster: [],
    milestones: [],
    library: { current: [], history: [] },
    viewer: { canSignOff: true },
    reads: { applications: READY, roster: READY, milestones: READY, library: READY },
    portfolio: {
      applications,
      roster: [],
      loading: false,
      applicationsError: null,
      rosterError: null,
      refetch: vi.fn(),
    } as unknown as PortfolioData,
    retry: vi.fn(),
  };
}

function makeCtx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: awardsCard.card,
    page: 'grants',
    visibility,
    orgKey: 'np-1',
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useAwardsExpandedModel', () => {
  it('maps recorded awards into gantt lanes and redacts names in summary visibility', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(GrantsPageDataValue, { value: makeData() }, children);
    const { result } = renderHook(() => useAwardsExpandedModel(makeCtx('full')), { wrapper });
    expect(result.current.graph?.kind).toBe('gantt');
    if (result.current.graph?.kind === 'gantt') {
      expect(result.current.graph.lanes[0]?.label).toBe('Youth Futures Grant');
    }
    const { result: sum } = renderHook(() => useAwardsExpandedModel(makeCtx('summary')), {
      wrapper,
    });
    if (sum.current.graph?.kind === 'gantt') {
      expect(sum.current.graph.lanes[0]?.label).toBe('Award 1');
    }
  });

  it('opens the 7-stage GrantScreen at Submit and Export stage from Awards so AwardToBooksSection is reachable', async () => {
    const onOpenGrant = vi.fn();
    const ctx = makeCtx('full');
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        GrantsPageDataValue,
        { value: makeData() },
        React.createElement(GrantsOpenLinkProvider, { link: null, onOpenGrant }, children),
      );
    const { result } = renderHook(() => useAwardsExpandedModel(ctx), { wrapper });
    expect(result.current.headerActions?.some((a) => a.id === 'open-grant-workspace')).toBe(true);
    await result.current.handlers?.onAction?.({ actionId: 'open-grant-workspace' });
    expect(ctx.collapse).toHaveBeenCalledTimes(1);
    expect(onOpenGrant).toHaveBeenCalledWith('aw-1', 'export');
  });
});
