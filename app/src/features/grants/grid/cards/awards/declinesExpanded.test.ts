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
import { declinesCard } from './declinesCard';
import { useDeclinesExpandedModel } from './declinesExpanded';

const READY = { state: 'ready', error: null } as const;

function makeData(): GrantsPageData {
  const applications = [
    {
      id: 'dec-1',
      nonprofit_id: 'np-1',
      grant_opportunity_id: 'opp-1',
      status: 'declined',
      amount_requested: 50_000,
      decision_date: '2026-04-01',
      notes: 'Reapply next cycle.',
      grant_opportunity: { title: 'Civic Arts Grant', funder_name: 'Metro Trust', deadline: null },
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
    card: declinesCard.card,
    page: 'grants',
    visibility,
    orgKey: 'np-1',
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useDeclinesExpandedModel', () => {
  it('builds dossier items for declined grants and redacts at summary visibility', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(GrantsPageDataValue, { value: makeData() }, children);
    const { result } = renderHook(() => useDeclinesExpandedModel(makeCtx('full')), { wrapper });
    expect(result.current.items).toHaveLength(1);
    expect(result.current.detail?.title).toBe('Civic Arts Grant');
    const { result: sum } = renderHook(() => useDeclinesExpandedModel(makeCtx('summary')), {
      wrapper,
    });
    expect(sum.current.detail?.title).toBe('Declined grant');
  });
});
