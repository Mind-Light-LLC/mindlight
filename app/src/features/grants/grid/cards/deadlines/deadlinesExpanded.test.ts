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
import { deadlinesCard } from './deadlinesCard';
import { useDeadlinesExpandedModel } from './deadlinesExpanded';

const READY = { state: 'ready', error: null } as const;
const FUTURE = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

function makeData(): GrantsPageData {
  const applications = [
    {
      id: 'dl-1',
      nonprofit_id: 'np-1',
      grant_opportunity_id: 'opp-1',
      status: 'in_progress',
      reminder_date: FUTURE,
      grant_opportunity: { title: 'Housing Support', funder_name: 'Civic Fund', deadline: FUTURE },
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
    card: deadlinesCard.card,
    page: 'grants',
    visibility,
    orgKey: 'np-1',
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useDeadlinesExpandedModel', () => {
  it('groups open deadlines into calendar columns and redacts at summary visibility', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(GrantsPageDataValue, { value: makeData() }, children);
    const { result } = renderHook(() => useDeadlinesExpandedModel(makeCtx('full')), { wrapper });
    expect(result.current.columns[0]?.events[0]?.title).toBe('Housing Support');
    const { result: sum } = renderHook(() => useDeadlinesExpandedModel(makeCtx('summary')), {
      wrapper,
    });
    expect(sum.current.columns[0]?.events[0]?.title).toBe('Open grant deadline');
  });
});
