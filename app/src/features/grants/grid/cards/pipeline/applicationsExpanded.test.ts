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
import { applicationsCard } from './applicationsCard';
import { useApplicationsExpandedModel } from './applicationsExpanded';

const READY = { state: 'ready', error: null } as const;

function makeData(): GrantsPageData {
  const applications = [
    {
      id: 'pipe-1',
      nonprofit_id: 'np-1',
      grant_opportunity_id: 'opp-1',
      status: 'in_progress',
      amount_requested: 100_000,
      grant_opportunity: {
        title: 'Community Resilience',
        funder_name: 'Oak Trust',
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
    card: applicationsCard.card,
    page: 'grants',
    visibility,
    orgKey: 'np-1',
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useApplicationsExpandedModel', () => {
  it('places applications into pipeline lanes and redacts names at summary', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(GrantsPageDataValue, { value: makeData() }, children);
    const { result } = renderHook(() => useApplicationsExpandedModel(makeCtx('full')), { wrapper });
    const drafting = result.current.lanes.find((l) => l.id === 'Drafting');
    expect(drafting?.cards[0]?.title).toBe('Community Resilience');
    const { result: sum } = renderHook(() => useApplicationsExpandedModel(makeCtx('summary')), {
      wrapper,
    });
    expect(sum.current.lanes.find((l) => l.id === 'Drafting')?.cards[0]?.title).toBe(
      'Grant application',
    );
  });

  it('opens the 7-stage GrantScreen when a pipeline card or Open grant workspace action is clicked', () => {
    const onOpenGrant = vi.fn();
    const ctx = makeCtx('full');
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        GrantsPageDataValue,
        { value: makeData() },
        React.createElement(GrantsOpenLinkProvider, { link: null, onOpenGrant }, children),
      );
    const { result } = renderHook(() => useApplicationsExpandedModel(ctx), { wrapper });
    expect(result.current.headerActions?.some((a) => a.id === 'open-grant-workspace')).toBe(true);
    result.current.handlers?.onSelectItem?.('pipe-1');
    expect(ctx.collapse).toHaveBeenCalledTimes(1);
    expect(onOpenGrant).toHaveBeenCalledWith('pipe-1', 'draft');
    result.current.handlers?.onAction?.({ actionId: 'open-grant-workspace' });
    expect(onOpenGrant).toHaveBeenCalledTimes(2);
  });
});
