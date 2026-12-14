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
import { matchesCard } from './matchesCard';
import { useMatchesExpandedModel } from './matchesExpanded';

const READY = { state: 'ready', error: null } as const;

function makeData(): GrantsPageData {
  const applications = [
    {
      id: 'm-1',
      nonprofit_id: 'np-1',
      grant_opportunity_id: 'opp-1',
      status: 'saved',
      amount_requested: 60_000,
      grant_opportunity: {
        title: 'Green Transit Match',
        funder_name: 'Climate Fund',
        deadline: null,
      },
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
    card: matchesCard.card,
    page: 'grants',
    visibility,
    orgKey: 'np-1',
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useMatchesExpandedModel', () => {
  it('lists saved matches with confirmation on promote and redacts at summary', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(GrantsPageDataValue, { value: makeData() }, children);
    const { result } = renderHook(() => useMatchesExpandedModel(makeCtx('full')), { wrapper });
    expect(result.current.items[0]?.title).toBe('Green Transit Match');
    expect(result.current.items[0]?.action.confirm).toBeDefined();
    const { result: sum } = renderHook(() => useMatchesExpandedModel(makeCtx('summary')), {
      wrapper,
    });
    expect(sum.current.items[0]?.title).toBe('Matched opportunity');
  });
});
