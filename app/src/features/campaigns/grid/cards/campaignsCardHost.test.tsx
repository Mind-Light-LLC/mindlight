import type { ReactNode } from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const philState = vi.hoisted(() => ({
  pendingAction: null as Record<string, unknown> | null,
}));

vi.mock('@features/phil', () => ({
  PHIL_UI_ACTION_EVENT: 'phil-ui-action',
  consumePhilUiActionHandoff: (predicate: (action: Record<string, unknown>) => boolean) => {
    const candidate = philState.pendingAction;
    if (candidate && predicate(candidate)) {
      philState.pendingAction = null;
      return candidate;
    }
    return null;
  },
}));

import { CAMPAIGN_LINKED_PROGRAM_SEED_KEY } from '@lib/programWorkspace.constants';
import { CampaignsPageDataValue } from '../data/CampaignsPageDataProvider';
import { campaignsPageFixture, readOf, type CampaignsPageData } from '../data/campaignsPageData';
import {
  CampaignsCardHostProvider,
  FOUR_BY_ONE,
  FOUR_BY_TWO,
  GiftRangePopupBody,
  ONE_BY_ONE,
  TWO_BY_ONE,
  TWO_BY_TWO,
  campaignsCardSpec,
  campaignsFaceState,
  fallbackBodyCampaigns,
  makeCampaignCardStateHook,
  newCampaignAction,
  openCampaignSubTab,
  resolveActiveBodyCampaign,
  useCampaignCreationHandoffs,
  useCampaignsCardHost,
  type CampaignsCardHostValue,
} from './campaignsCardHost';
import type { FaceModel } from './faceModel';

const NOW = new Date('2026-11-18T12:00:00Z');
const READY = readOf(false, null);

function makeHost(overrides: Partial<CampaignsCardHostValue> = {}): CampaignsCardHostValue {
  return {
    now: NOW,
    planType: 'pro',
    nonprofit: { id: 'org-fixture', name: 'Harbor Stage' },
    rawCampaigns: [
      { id: 'camp-winter', name: 'Winter Appeal', status: 'draft' },
      { id: 'camp-stage', name: 'Stage Door', status: 'active', goal: 1_200_000 },
    ],
    selectedCampaign: null,
    setSelectedCampaign: vi.fn(),
    userPermissions: {
      canCreateCampaigns: true,
      canEditCampaigns: true,
      canArchiveCampaigns: true,
      canDeleteCampaigns: true,
    },
    onNewCampaign: vi.fn(),
    onEditCampaign: vi.fn(),
    onViewGrants: vi.fn(),
    onArchive: vi.fn(),
    onDelete: vi.fn(),
    onOpenDocument: vi.fn(),
    onRecordPledge: vi.fn(),
    onOpenCard: vi.fn(),
    ...overrides,
  };
}

function wrap(data: CampaignsPageData, host?: CampaignsCardHostValue) {
  return function Wrapper({ children }: { children: ReactNode }) {
    const inner = host ? (
      <CampaignsCardHostProvider value={host}>{children}</CampaignsCardHostProvider>
    ) : (
      children
    );
    return <CampaignsPageDataValue value={data}>{inner}</CampaignsPageDataValue>;
  };
}

describe('campaignsCardHost context and specs', () => {
  it('returns null outside CampaignsCardHostProvider and provides the host inside it', () => {
    expect(renderHook(() => useCampaignsCardHost()).result.current).toBeNull();
    const host = makeHost();
    const { result } = renderHook(() => useCampaignsCardHost(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <CampaignsCardHostProvider value={host}>{children}</CampaignsCardHostProvider>
      ),
    });
    expect(result.current).toBe(host);
  });

  it('builds resizable campaigns card definitions with page="campaigns" and size presets', () => {
    expect(ONE_BY_ONE).toEqual({ colSpan: 1, rowSpan: 1 });
    expect(TWO_BY_ONE).toEqual({ colSpan: 2, rowSpan: 1 });
    expect(TWO_BY_TWO).toEqual({ colSpan: 2, rowSpan: 2 });
    expect(FOUR_BY_ONE).toEqual({ colSpan: 4, rowSpan: 1 });
    expect(FOUR_BY_TWO).toEqual({ colSpan: 4, rowSpan: 2 });

    const defaultGroup = campaignsCardSpec('case', 'Case builder', ONE_BY_ONE);
    expect(defaultGroup).toMatchObject({
      key: 'case',
      page: 'campaigns',
      group: 'programs',
      fixed: false,
      defaultSize: ONE_BY_ONE,
      minSize: ONE_BY_ONE,
      maxSize: FOUR_BY_TWO,
      presets: [ONE_BY_ONE, TWO_BY_ONE, TWO_BY_TWO],
    });

    const moneyGroup = campaignsCardSpec(
      'raised',
      'Raised toward goal',
      TWO_BY_TWO,
      'money-totals',
    );
    expect(moneyGroup).toMatchObject({
      page: 'campaigns',
      group: 'money-totals',
      fixed: false,
      defaultSize: TWO_BY_TWO,
      minSize: ONE_BY_ONE,
      maxSize: FOUR_BY_TWO,
      presets: [ONE_BY_ONE, TWO_BY_ONE, TWO_BY_TWO, FOUR_BY_TWO],
    });

    const timeline = campaignsCardSpec('timeline', 'Timeline', FOUR_BY_ONE);
    expect(timeline).toMatchObject({
      page: 'campaigns',
      fixed: false,
      defaultSize: FOUR_BY_ONE,
      minSize: TWO_BY_ONE,
      maxSize: FOUR_BY_TWO,
      presets: [TWO_BY_ONE, FOUR_BY_ONE, FOUR_BY_TWO],
    });
  });

  it('maps FaceModel states onto CardState values', () => {
    const retry = vi.fn();
    const action = { label: 'New campaign', onClick: vi.fn() };

    expect(campaignsFaceState({ state: 'loading' }, retry)).toEqual({ status: 'loading' });
    expect(campaignsFaceState({ state: 'failed', sentence: 'Offline' }, retry)).toEqual({
      status: 'error',
      retry,
    });
    expect(campaignsFaceState({ state: 'empty', sentence: 'None yet.' }, retry, action)).toEqual({
      status: 'empty',
      title: 'No campaign yet',
      message: 'None yet.',
      action,
    });
    expect(
      campaignsFaceState(
        { state: 'empty', sentence: 'No doc.' },
        retry,
        action,
        'No case document yet',
      ),
    ).toEqual({
      status: 'empty',
      title: 'No case document yet',
      message: 'No doc.',
      action,
    });
    expect(
      campaignsFaceState({ state: 'ready', value: 1 } as FaceModel<{ value: number }>, retry),
    ).toEqual({
      status: 'ready',
    });
  });
});

describe('campaignsCardHost body helpers and state hook', () => {
  it('builds fallback body campaigns and resolves the active campaign with or without a host', () => {
    const data = campaignsPageFixture();
    const fallback = fallbackBodyCampaigns(data);
    expect(fallback).toHaveLength(2);
    expect(fallback[0]).toMatchObject({ id: 'camp-winter', name: 'Winter Appeal', raised: 0 });
    expect(fallback[1]).toMatchObject({
      id: 'camp-stage',
      name: 'Stage Door',
      goal: 1_200_000,
      raised: 36_000,
      document_content: { word_count: 1840, updated_at: '2026-11-10T17:00:00Z' },
    });

    expect(resolveActiveBodyCampaign(data, null).active?.id).toBe('camp-stage');

    const selected = { id: 'camp-winter', name: 'Winter Appeal' };
    const withSelected = makeHost({ selectedCampaign: selected });
    expect(resolveActiveBodyCampaign(data, withSelected)).toEqual({
      campaigns: withSelected.rawCampaigns,
      active: selected,
    });

    const emptyData = campaignsPageFixture({ campaigns: [], campaign: null });
    expect(resolveActiveBodyCampaign(emptyData, null)).toEqual({ campaigns: [], active: null });
  });

  it('gates newCampaignAction by permission, maps sub-tabs to cards, and wires makeCampaignCardStateHook', () => {
    const host = makeHost();
    expect(newCampaignAction(null)).toBeUndefined();
    expect(
      newCampaignAction(
        makeHost({
          userPermissions: {
            canCreateCampaigns: false,
            canEditCampaigns: false,
            canArchiveCampaigns: false,
            canDeleteCampaigns: false,
          },
        }),
      ),
    ).toBeUndefined();
    expect(newCampaignAction(host)?.label).toBe('New campaign');

    const open = vi.fn();
    const go = openCampaignSubTab(open);
    go('overview');
    go('case-builder');
    go('quiet-phase');
    go('timeline');
    expect(open.mock.calls.map((c) => c[0])).toEqual(['raised', 'case', 'quiet-phase', 'timeline']);

    const useEmptyHook = makeCampaignCardStateHook(() => ({
      state: 'empty',
      sentence: 'Start a campaign.',
    }));
    const { result } = renderHook(() => useEmptyHook(), {
      wrapper: wrap(campaignsPageFixture(), host),
    });
    expect(result.current.status).toBe('empty');
    if (result.current.status === 'empty') {
      result.current.action?.onClick();
    }
    expect(host.onNewCampaign).toHaveBeenCalledTimes(1);
  });
});

describe('GiftRangePopupBody', () => {
  it('renders loading, failed, empty, ready, and initialFilter gift-range pop-up states', () => {
    const open = vi.fn();
    const close = vi.fn();
    const card = campaignsCardSpec('gift-range', 'Gift range', TWO_BY_ONE, 'money-totals');

    const loadingData = campaignsPageFixture({
      reads: { campaigns: readOf(true, null), pledges: READY, giftTotals: READY },
    });
    const v1 = render(<GiftRangePopupBody card={card} open={open} close={close} />, {
      wrapper: wrap(loadingData),
    });
    expect(screen.getByLabelText('Loading Gift range')).toBeInTheDocument();
    v1.unmount();

    const retry = vi.fn();
    const failedData = campaignsPageFixture({
      retry,
      reads: { campaigns: readOf(false, 'Network down'), pledges: READY, giftTotals: READY },
    });
    const v2 = render(<GiftRangePopupBody card={card} open={open} close={close} />, {
      wrapper: wrap(failedData),
    });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    v2.unmount();

    const emptyData = campaignsPageFixture({ campaigns: [], campaign: null });
    const v3 = render(<GiftRangePopupBody card={card} open={open} close={close} />, {
      wrapper: wrap(emptyData),
    });
    expect(screen.getByText('No campaign yet. Start one to see it here.')).toBeInTheDocument();
    v3.unmount();

    const host = makeHost();
    const v4 = render(<GiftRangePopupBody card={card} open={open} close={close} />, {
      wrapper: wrap(campaignsPageFixture(), host),
    });
    expect(screen.getByText('Gift level')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open Quiet phase' }));
    expect(open).toHaveBeenCalledWith('quiet-phase');
    fireEvent.click(screen.getByRole('button', { name: 'Record pledge in Donors' }));
    expect(host.onRecordPledge).toHaveBeenCalledTimes(1);
    v4.unmount();

    const v5 = render(
      <GiftRangePopupBody
        card={card}
        open={open}
        close={close}
        initialFilter={{ category: 'lead' }}
      />,
      { wrapper: wrap(campaignsPageFixture(), host) },
    );
    expect(screen.getByText('Focused on $240,000 and up.')).toBeInTheDocument();
    expect(screen.getByText('$240,000 and up')).toBeInTheDocument();
    expect(screen.queryByText('Under $240,000')).toBeNull();
    fireEvent.click(screen.getByTestId('gift-range-popup-reset'));
    expect(screen.getByText('Under $240,000')).toBeInTheDocument();
    v5.unmount();
  });
});

describe('useCampaignCreationHandoffs', () => {
  beforeEach(() => {
    philState.pendingAction = null;
    sessionStorage.clear();
  });

  afterEach(() => {
    philState.pendingAction = null;
    sessionStorage.clear();
  });

  it('consumes pending and live Phil campaign creation handoffs and ignores non-campaign actions', () => {
    const setEditingCampaign = vi.fn();
    const setSeedCampaign = vi.fn();
    const setModalOpen = vi.fn();

    philState.pendingAction = {
      type: 'open_creation_flow',
      entityKind: 'campaign',
      prefill: { name: 'Capital Drive' },
    };

    renderHook(() =>
      useCampaignCreationHandoffs({ setEditingCampaign, setSeedCampaign, setModalOpen }),
    );
    expect(setEditingCampaign).toHaveBeenCalledWith(null);
    expect(setSeedCampaign).toHaveBeenCalledWith({ name: 'Capital Drive' });
    expect(setModalOpen).toHaveBeenCalledWith(true);

    setEditingCampaign.mockClear();
    setSeedCampaign.mockClear();
    setModalOpen.mockClear();

    act(() => {
      window.dispatchEvent(new CustomEvent('phil-ui-action', { detail: { action: null } }));
      window.dispatchEvent(
        new CustomEvent('phil-ui-action', {
          detail: { action: { type: 'open_creation_flow', entityKind: 'grant' } },
        }),
      );
    });
    expect(setModalOpen).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(
        new CustomEvent('phil-ui-action', {
          detail: { action: { type: 'open_creation_flow', entityKind: 'campaign' } },
        }),
      );
    });
    expect(setSeedCampaign).toHaveBeenCalledWith(null);
    expect(setModalOpen).toHaveBeenCalledWith(true);
  });

  it('consumes a valid linked-program UUID seed from sessionStorage and ignores invalid values', () => {
    const setEditingCampaign = vi.fn();
    const setSeedCampaign = vi.fn();
    const setModalOpen = vi.fn();

    sessionStorage.setItem(CAMPAIGN_LINKED_PROGRAM_SEED_KEY, 'not-a-uuid');
    const first = renderHook(() =>
      useCampaignCreationHandoffs({ setEditingCampaign, setSeedCampaign, setModalOpen }),
    );
    expect(setModalOpen).not.toHaveBeenCalled();
    first.unmount();

    const programId = '123e4567-e89b-12d3-a456-426614174000';
    sessionStorage.setItem(CAMPAIGN_LINKED_PROGRAM_SEED_KEY, programId);
    renderHook(() =>
      useCampaignCreationHandoffs({ setEditingCampaign, setSeedCampaign, setModalOpen }),
    );
    expect(sessionStorage.getItem(CAMPAIGN_LINKED_PROGRAM_SEED_KEY)).toBeNull();
    expect(setSeedCampaign).toHaveBeenCalledWith({ program_id: programId });
    expect(setEditingCampaign).toHaveBeenCalledWith(null);
    expect(setModalOpen).toHaveBeenCalledWith(true);
  });
});
