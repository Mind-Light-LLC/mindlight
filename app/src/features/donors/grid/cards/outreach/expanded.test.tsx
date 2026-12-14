import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { DonorCardDataProvider } from '../../data/DonorCardData';
import { DonorPeopleFromCardData, DonorsPageProvider } from '../../data/cardHost';
import { automationsCard, outreachCard, thanksCard } from './cards';
import { useAutomationsExpanded, useOutreachExpanded, useThanksExpanded } from './expanded';

const hooks = vi.hoisted(() => ({
  approve: vi.fn(),
  reject: vi.fn(),
  toggleRule: vi.fn(),
  removeRule: vi.fn(),
}));

vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => ({ isAdminOrFounder: true }) }));
vi.mock('@contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u-1' } }) }));
vi.mock('../../../hooks/useDonorList', () => ({
  useDonorList: () => ({
    donors: [
      {
        id: 'd1',
        name: 'Ada',
        giftCount: 1,
        totalGiven: 200,
        firstGift: '2026-11-05',
        lastGift: '2026-11-05',
        donationIds: ['g1'],
      },
    ],
    loading: false,
    error: null,
    contactsTruncated: false,
  }),
}));
vi.mock('../../../donor-outreach-log/useOutreachApprovals', () => ({
  useOutreachApprovals: () => ({
    items: [
      {
        id: 'w1',
        kindLabel: 'Draft',
        subject: 'Thank you',
        title: 'Thank you',
        audienceLabel: 'Ada',
        createdAt: '2026-11-09T10:00:00Z',
      },
    ],
    loading: false,
    error: null,
    approve: hooks.approve,
    reject: hooks.reject,
    busyId: null,
    notice: null,
  }),
}));
vi.mock('../../../donor-outreach-log/useOutreachActivity', () => ({
  useOutreachActivity: () => ({ items: [], loading: false, error: null }),
}));
vi.mock('../../../donor-automations/useDonorAutomations', () => ({
  useDonorAutomations: () => ({
    rules: [
      {
        id: 'r1',
        name: 'First gift',
        trigger_kind: 'first_gift',
        trigger_config: {},
        action_kind: 'draft_thank_you',
        is_active: true,
        last_evaluated_at: null,
      },
    ],
    matchesByRule: { r1: [] },
    donorCount: 1,
    loading: false,
    error: '',
    toggleRule: hooks.toggleRule,
    removeRule: hooks.removeRule,
  }),
}));
vi.mock('@hooks/usePledges', () => ({
  usePledges: () => ({ pledges: [], loading: false, error: '' }),
}));

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <DonorsPageProvider
      value={{ importGiving: vi.fn(), outreachState: 'waiting', cardKeys: new Set() }}
    >
      <DonorCardDataProvider
        nonprofitId="np-1"
        donations={[{ id: 'g1', donor_name: 'Ada', amount: 200, received_date: '2026-11-05' }]}
        now={new Date('2026-11-10T12:00:00Z')}
      >
        <DonorPeopleFromCardData retry={vi.fn()}>{children}</DonorPeopleFromCardData>
      </DonorCardDataProvider>
    </DonorsPageProvider>
  );
}

beforeEach(() => {
  hooks.approve.mockReset();
  hooks.reject.mockReset();
  hooks.toggleRule.mockReset();
  hooks.removeRule.mockReset();
});

describe('outreach expanded hooks', () => {
  it('approves and rejects pending drafts and hides actions in summary view', async () => {
    const ctx: ExpandedStencilContext = {
      card: outreachCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open: vi.fn(),
      readOnlyActor: false,
    };
    const { result } = renderHook(() => useOutreachExpanded(ctx), { wrapper: Wrapper });
    await act(async () => {
      await result.current.handlers?.onAction?.({ actionId: 'approve-send' });
      await result.current.handlers?.onAction?.({ actionId: 'reject-draft' });
    });
    expect(hooks.approve).toHaveBeenCalledTimes(1);
    expect(hooks.reject).toHaveBeenCalledTimes(1);

    const summary = renderHook(() => useOutreachExpanded({ ...ctx, visibility: 'summary' }), {
      wrapper: Wrapper,
    });
    expect(summary.result.current.actions).toEqual([]);
  });

  it('lists open thank-you notes and toggles/removes automation rules', async () => {
    const thanksCtx: ExpandedStencilContext = {
      card: thanksCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open: vi.fn(),
      readOnlyActor: false,
    };
    const { result: thanks } = renderHook(() => useThanksExpanded(thanksCtx), { wrapper: Wrapper });
    expect(thanks.current.rows).toHaveLength(1);

    const autoCtx: ExpandedStencilContext = {
      card: automationsCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open: vi.fn(),
      readOnlyActor: false,
    };
    const { result: auto } = renderHook(() => useAutomationsExpanded(autoCtx), {
      wrapper: Wrapper,
    });
    await act(async () => {
      await auto.current.handlers?.onAction?.({ actionId: 'toggle-rule' });
      await auto.current.handlers?.onAction?.({ actionId: 'remove-rule' });
    });
    expect(hooks.toggleRule).toHaveBeenCalledTimes(1);
    expect(hooks.removeRule).toHaveBeenCalledTimes(1);
  });
});
