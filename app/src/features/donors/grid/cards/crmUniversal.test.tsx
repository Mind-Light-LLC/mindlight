import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CardFace, CardFrame } from '@features/widgets';
import type { CardModule, CardSizeClass, CardSlot, StencilOpen } from '@features/widgets';
import { DonorCardDataProvider } from '../data/DonorCardData';
import { DonorPeopleFromCardData, DonorsPageProvider } from '../data/cardHost';
import {
  CRM_UNIVERSAL_CARDS,
  duplicateQueueCard,
  institutionalAccountsCard,
  pledgeSchedulesCard,
} from './crmUniversal';

const hooks = vi.hoisted(() => ({
  donorList: vi.fn(),
  approvals: vi.fn(),
  activity: vi.fn(),
  pledges: vi.fn(),
}));
vi.mock('../../hooks/useDonorList', () => ({ useDonorList: hooks.donorList }));
vi.mock('../../donor-outreach-log/useOutreachApprovals', () => ({
  useOutreachApprovals: hooks.approvals,
}));
vi.mock('../../donor-outreach-log/useOutreachActivity', () => ({
  useOutreachActivity: hooks.activity,
}));
vi.mock('@hooks/usePledges', () => ({ usePledges: hooks.pledges }));

const NOW = new Date('2026-11-10T12:00:00Z');
const openCard = vi.fn();
const retry = vi.fn();

function Page({ children }: { children: ReactNode }) {
  return (
    <DonorsPageProvider value={{ openCard, outreachState: 'drafts', cardKeys: new Set() }}>
      <DonorCardDataProvider nonprofitId="np-1" donations={[]} now={NOW}>
        <DonorPeopleFromCardData retry={retry}>{children}</DonorPeopleFromCardData>
      </DonorCardDataProvider>
    </DonorsPageProvider>
  );
}

function slotFor(
  module: CardModule,
  sizeClass: CardSizeClass,
  opts?: { visibility?: 'full' | 'summary' },
): CardSlot {
  const size = {
    colSpan: sizeClass === '1x1' || sizeClass === 'tall' ? 1 : 2,
    rowSpan: sizeClass === 'tall' || sizeClass === 'large' ? 2 : 1,
  };
  return {
    card: module.card,
    visibility: opts?.visibility ?? 'full',
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

function renderStencil(
  module: CardModule,
  sizeClass: CardSizeClass,
  opts?: { visibility?: 'full' | 'summary'; open?: StencilOpen },
) {
  return render(
    <Page>
      <CardFace module={module} slot={slotFor(module, sizeClass, opts)} open={opts?.open} />
    </Page>,
  );
}

function FramedCard({
  module,
  sizeClass,
  opts,
}: {
  module: CardModule;
  sizeClass: CardSizeClass;
  opts?: { visibility?: 'full' | 'summary'; open?: StencilOpen };
}) {
  const slot = slotFor(module, sizeClass, opts);
  const state = module.useCardState();
  return (
    <CardFrame slot={slot} icon={module.icon} state={state}>
      <CardFace module={module} slot={slot} open={opts?.open} />
    </CardFrame>
  );
}

function renderFramed(
  module: CardModule,
  sizeClass: CardSizeClass,
  opts?: { visibility?: 'full' | 'summary'; open?: StencilOpen },
) {
  return render(
    <Page>
      <FramedCard module={module} sizeClass={sizeClass} opts={opts} />
    </Page>,
  );
}

function stateOf(module: CardModule) {
  const wrapper = ({ children }: { children: ReactNode }) => <Page>{children}</Page>;
  return renderHook(() => module.useCardState(), { wrapper });
}

beforeEach(() => {
  openCard.mockReset();
  retry.mockReset();
  hooks.donorList.mockReturnValue({
    donors: [],
    loading: false,
    error: null,
    contactsTruncated: false,
  });
  hooks.approvals.mockReturnValue({ items: [], loading: false, error: null });
  hooks.activity.mockReturnValue({ items: [], loading: false, error: null });
  hooks.pledges.mockReturnValue({ pledges: [], loading: false, error: '' });
});

describe('CRM_UNIVERSAL_CARDS', () => {
  it('registers institutional-accounts, pledge-schedules, and duplicate-queue on the donors page', () => {
    expect(CRM_UNIVERSAL_CARDS.map((m) => m.card.key)).toEqual([
      'institutional-accounts',
      'pledge-schedules',
      'duplicate-queue',
    ]);
    for (const mod of CRM_UNIVERSAL_CARDS) {
      expect(mod.card.page).toBe('donors');
      expect(mod.card.group).toBe('donor-detail');
      expect(mod.popup.size).toBe('wide');
    }
  });

  it('renders institutional-accounts with setup stencil and opens its card via DonorsPageDoors', () => {
    const open = vi.fn();
    const { unmount } = renderStencil(institutionalAccountsCard, '1x1', { open });
    expect(screen.getByText('Foundations, corporations, and DAF sponsors')).toBeInTheDocument();
    expect(
      screen.queryByText('Browse institutional donor accounts and contact affiliations.'),
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open accounts' }));
    expect(openCard).toHaveBeenCalledWith('institutional-accounts');
    unmount();

    renderStencil(institutionalAccountsCard, 'wide', { open });
    expect(
      screen.getByText('Browse institutional donor accounts and contact affiliations.'),
    ).toBeInTheDocument();
  });

  it('renders pledge-schedules with figure stencil across empty, active, and overdue pledges', () => {
    const { unmount } = renderStencil(pledgeSchedulesCard, '1x1');
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('pledges')).toBeInTheDocument();
    expect(screen.getByText('None active')).toBeInTheDocument();
    unmount();

    hooks.pledges.mockReturnValue({
      pledges: [
        {
          id: 'p1',
          donor_name: 'Ada',
          total_amount: 500,
          received_amount: 0,
          status: 'active',
          installments: [
            {
              id: 'i1',
              sequence_number: 1,
              due_date: '2026-10-01',
              amount: 500,
              received_amount: 0,
              status: 'scheduled',
            },
          ],
        },
      ],
      loading: false,
      error: '',
    });
    renderStencil(pledgeSchedulesCard, 'large', { open: vi.fn() });
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('pledge')).toBeInTheDocument();
    expect(screen.getByText('1 overdue')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open schedules' })).toBeInTheDocument();
  });

  it('renders duplicate-queue with actions stencil, opens candidate items, and hides names on summary', () => {
    const { unmount } = renderStencil(duplicateQueueCard, '1x1');
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('No potential duplicate donor records found.')).toBeInTheDocument();
    unmount();

    hooks.donorList.mockReturnValue({
      donors: [
        {
          id: 'd1',
          name: 'Ada Lovelace',
          email: 'ada@example.org',
          giftCount: 1,
          totalGiven: 100,
          firstGift: '2026-10-01',
          lastGift: '2026-10-01',
          donationIds: ['g1'],
          sources: ['mindlight'],
          affinity: { riskLevel: 'safe' },
        },
        {
          id: 'd2',
          name: 'Ada Lovelace',
          email: 'ada@example.org',
          giftCount: 2,
          totalGiven: 200,
          firstGift: '2026-09-01',
          lastGift: '2026-09-01',
          donationIds: ['g2'],
          sources: ['mindlight'],
          affinity: { riskLevel: 'safe' },
        },
      ],
      loading: false,
      error: null,
      contactsTruncated: false,
    });
    const open = vi.fn();
    const { unmount: unmountFull } = renderStencil(duplicateQueueCard, 'large', { open });
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('potential duplicate')).toBeInTheDocument();
    expect(screen.getByText('Ada Lovelace / Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('Review')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ada Lovelace \/ Ada Lovelace/ }));
    expect(open).toHaveBeenCalledWith({ item: 'd1::d2' });
    unmountFull();

    renderStencil(duplicateQueueCard, 'wide', { visibility: 'summary', open });
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Ada Lovelace / Ada Lovelace')).toBeNull();
  });

  it('surfaces loading and error with retry on pledge-schedules while preserving settled zero state', () => {
    expect(stateOf(institutionalAccountsCard).result.current).toEqual({ status: 'ready' });

    hooks.pledges.mockReturnValue({ pledges: [], loading: true, error: '' });
    expect(stateOf(pledgeSchedulesCard).result.current).toEqual({ status: 'loading' });
    const loadingView = renderFramed(pledgeSchedulesCard, '1x1');
    expect(screen.getByLabelText('Loading Pledge schedules')).toBeInTheDocument();
    expect(screen.queryByText('None active')).toBeNull();
    loadingView.unmount();

    hooks.pledges.mockReturnValue({ pledges: [], loading: false, error: 'DB down' });
    const failed = stateOf(pledgeSchedulesCard).result.current;
    expect(failed).toMatchObject({ status: 'error' });
    const errorView = renderFramed(pledgeSchedulesCard, '1x1');
    expect(screen.getByRole('alert')).toHaveTextContent('Pledge schedules could not load.');
    expect(screen.queryByText('None active')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    errorView.unmount();

    hooks.pledges.mockReturnValue({ pledges: [], loading: false, error: '' });
    expect(stateOf(pledgeSchedulesCard).result.current).toEqual({ status: 'ready' });
    const zeroView = renderFramed(pledgeSchedulesCard, '1x1');
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('pledges')).toBeInTheDocument();
    expect(screen.getByText('None active')).toBeInTheDocument();
    zeroView.unmount();

    hooks.pledges.mockReturnValue({
      pledges: [
        {
          id: 'p1',
          donor_name: 'Ada',
          total_amount: 100,
          received_amount: 0,
          status: 'active',
          installments: [],
        },
      ],
      loading: true,
      error: '',
    });
    expect(stateOf(pledgeSchedulesCard).result.current).toEqual({ status: 'ready' });
  });

  it('surfaces loading and error with retry on duplicate-queue while preserving settled zero state', () => {
    hooks.donorList.mockReturnValue({
      donors: [],
      loading: true,
      error: null,
      contactsTruncated: false,
    });
    expect(stateOf(duplicateQueueCard).result.current).toEqual({ status: 'loading' });
    const loadingView = renderFramed(duplicateQueueCard, '1x1');
    expect(screen.getByLabelText('Loading Duplicate review')).toBeInTheDocument();
    expect(screen.queryByText('No potential duplicate donor records found.')).toBeNull();
    loadingView.unmount();

    hooks.donorList.mockReturnValue({
      donors: [],
      loading: false,
      error: 'Contacts down',
      contactsTruncated: false,
    });
    const failed = stateOf(duplicateQueueCard).result.current;
    expect(failed).toMatchObject({ status: 'error' });
    const errorView = renderFramed(duplicateQueueCard, '1x1');
    expect(screen.getByRole('alert')).toHaveTextContent('Duplicate review could not load.');
    expect(screen.queryByText('No potential duplicate donor records found.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    errorView.unmount();

    hooks.donorList.mockReturnValue({
      donors: [],
      loading: false,
      error: null,
      contactsTruncated: false,
    });
    expect(stateOf(duplicateQueueCard).result.current).toEqual({ status: 'ready' });
    const zeroView = renderFramed(duplicateQueueCard, '1x1');
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('potential duplicates')).toBeInTheDocument();
    expect(screen.getByText('No potential duplicate donor records found.')).toBeInTheDocument();
    zeroView.unmount();

    hooks.donorList.mockReturnValue({
      donors: [{ id: 'd1', name: 'Ada', giftCount: 1, totalGiven: 100 }],
      loading: true,
      error: null,
      contactsTruncated: false,
    });
    expect(stateOf(duplicateQueueCard).result.current).toEqual({ status: 'ready' });
  });
});
