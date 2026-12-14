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
import { approvalsCard } from './approvalsCard';
import { useApprovalsExpandedModel } from './approvalsExpanded';

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1' }, profile: { full_name: 'Elena Diaz' } }),
}));

const READY = { state: 'ready', error: null } as const;

function makeData(canSignOff: boolean): GrantsPageData {
  const applications = [
    {
      id: 'app-1',
      nonprofit_id: 'np-1',
      grant_opportunity_id: 'opp-1',
      status: 'in_review',
      phil_drafted_at: '2026-05-01T12:00:00Z',
      amount_requested: 95_000,
      grant_opportunity: {
        title: 'Literacy Initiative',
        funder_name: 'State Fund',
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
    viewer: { canSignOff },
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

function makeCtx(readOnlyActor: string | null = null): ExpandedStencilContext {
  return {
    card: approvalsCard.card,
    page: 'grants',
    visibility: 'full',
    orgKey: 'np-1',
    collapse: vi.fn(),
    open: vi.fn(),
    readOnlyActor,
  };
}

describe('useApprovalsExpandedModel', () => {
  it('requires confirm on Approve for signers and omits write actions for non-signers', () => {
    const signerWrap = ({ children }: { children: React.ReactNode }) =>
      React.createElement(GrantsPageDataValue, { value: makeData(true) }, children);
    const { result } = renderHook(() => useApprovalsExpandedModel(makeCtx(null)), {
      wrapper: signerWrap,
    });
    expect(result.current.rows[0]?.actions.find((a) => a.id === 'approve')?.confirm).toBeDefined();

    const viewerWrap = ({ children }: { children: React.ReactNode }) =>
      React.createElement(GrantsPageDataValue, { value: makeData(false) }, children);
    const { result: ro } = renderHook(() => useApprovalsExpandedModel(makeCtx('Leadership')), {
      wrapper: viewerWrap,
    });
    expect(ro.current.rows[0]?.actions).toHaveLength(0);
    expect(ro.current.rows[0]?.handoffNote).toBe('Leadership signs off');
  });

  it('opens the 7-stage GrantScreen at Submit and Export stage from the sign-off queue', async () => {
    const onOpenGrant = vi.fn();
    const ctx = makeCtx(null);
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        GrantsPageDataValue,
        { value: makeData(true) },
        React.createElement(GrantsOpenLinkProvider, { link: null, onOpenGrant }, children),
      );
    const { result } = renderHook(() => useApprovalsExpandedModel(ctx), { wrapper });
    expect(result.current.rows[0]?.actions.some((a) => a.id === 'open-grant-workspace')).toBe(true);
    await result.current.handlers?.onAction?.({
      actionId: 'open-grant-workspace',
      itemId: 'app-1',
    });
    expect(ctx.collapse).toHaveBeenCalledTimes(1);
    expect(onOpenGrant).toHaveBeenCalledWith('app-1', 'export');
  });
});
