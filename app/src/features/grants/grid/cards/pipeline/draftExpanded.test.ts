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
import { draftCard } from './draftCard';
import { useDraftExpandedModel } from './draftExpanded';

const READY = { state: 'ready', error: null } as const;

function makeData(): GrantsPageData {
  const applications = [
    {
      id: 'dr-1',
      nonprofit_id: 'np-1',
      grant_opportunity_id: 'opp-1',
      status: 'in_progress',
      amount_requested: 150_000,
      grant_opportunity: { title: 'After-School Stem', funder_name: 'Tech Fund', deadline: null },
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
    card: draftCard.card,
    page: 'grants',
    visibility,
    orgKey: 'np-1',
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useDraftExpandedModel', () => {
  it('exposes studio fields for active draft and requires confirmation before sending for sign-off', () => {
    const onOpenGrant = vi.fn();
    const ctx = makeCtx('full');
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        GrantsPageDataValue,
        { value: makeData() },
        React.createElement(GrantsOpenLinkProvider, { link: null, onOpenGrant }, children),
      );
    const { result } = renderHook(() => useDraftExpandedModel(ctx), { wrapper });
    expect(result.current.fields.length).toBeGreaterThanOrEqual(2);
    expect(result.current.actions.find((a) => a.id === 'send-for-signoff')?.confirm).toBeDefined();
    expect(result.current.headerActions?.some((a) => a.id === 'open-grant-workspace')).toBe(true);
    void result.current.handlers?.onAction?.({ actionId: 'open-grant-workspace' });
    expect(ctx.collapse).toHaveBeenCalledTimes(1);
    expect(onOpenGrant).toHaveBeenCalledWith('dr-1', 'draft');
  });
});
