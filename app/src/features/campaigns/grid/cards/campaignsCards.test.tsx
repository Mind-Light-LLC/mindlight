import type { ReactNode } from 'react';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../components/CampaignsOverviewSection', () => ({
  CampaignsOverviewSection: (p: {
    campaigns: Array<{ name?: string }>;
    onOpenTab?: (tab: 'case-builder') => void;
  }) => (
    <div data-testid="popup-overview">
      <span>{p.campaigns.map((c) => c.name).join(', ')}</span>
      <button type="button" onClick={() => p.onOpenTab?.('case-builder')}>
        Read the case
      </button>
    </div>
  ),
}));
vi.mock('../../CaseBuilder', () => ({
  default: (p: { campaign?: { name?: string } }) => (
    <div data-testid="popup-case">{p.campaign?.name ?? 'none'}</div>
  ),
}));
vi.mock('../../QuietPhaseDashboard', () => ({
  default: (p: { campaign?: { name?: string }; onOpenTab?: (tab: 'timeline') => void }) => (
    <div data-testid="popup-quiet-phase">
      <span>{p.campaign?.name ?? 'none'}</span>
      <button type="button" onClick={() => p.onOpenTab?.('timeline')}>
        Open timeline
      </button>
    </div>
  ),
}));
vi.mock('../../components/CampaignsTimelinePanel', () => ({
  CampaignsTimelinePanel: (p: { selectedCampaign: { name?: string } | null }) => (
    <div data-testid="popup-timeline">{p.selectedCampaign?.name ?? 'none'}</div>
  ),
}));

import {
  CardFace,
  ExpandedStencilSurface,
  cardSize,
  type CardModule,
  type CardSizeClass,
  type CardSlot,
  type ExpandedStencilContext,
} from '@features/widgets';
import { CampaignsPageDataValue } from '../data/CampaignsPageDataProvider';
import { campaignsPageFixture, readOf, type CampaignsPageData } from '../data/campaignsPageData';
import { CAMPAIGNS_CARD_KEYS } from '../deepLinks';
import { CampaignsCardHostProvider, type CampaignsCardHostValue } from './campaignsCardHost';
import {
  CAMPAIGNS_CARD_MODULES,
  CASE_CARD,
  GIFT_RANGE_CARD,
  QUIET_PHASE_CARD,
  RAISED_CARD,
  TIMELINE_CARD,
} from './campaignsCards';

const NOW = new Date('2026-11-18T12:00:00Z');
const READY = readOf(false, null);

const slotAt = (
  m: CardModule,
  sizeClass: CardSizeClass = 'large',
  visibility: CardSlot['visibility'] = 'full',
  cols = sizeClass === '1x1' ? 1 : 2,
  rows = sizeClass === '1x1' || sizeClass === 'wide' ? 1 : 2,
): CardSlot => ({
  card: m.card,
  visibility,
  savedSize: cardSize(cols, rows),
  size: cardSize(cols, rows),
  sizeClass,
  lifted: false,
  controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
});

const makeHost = (): CampaignsCardHostValue => ({
  now: NOW,
  planType: 'pro',
  nonprofit: { id: 'org-fixture', name: 'Harbor Stage' },
  rawCampaigns: [{ id: 'camp-stage', name: 'Stage Door', goal: 1_200_000 }],
  selectedCampaign: { id: 'camp-stage', name: 'Stage Door', goal: 1_200_000 },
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
});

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

function mockMatchMedia(matches: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

beforeEach(() => {
  mockMatchMedia(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CAMPAIGNS_CARD_MODULES', () => {
  it('registers all five resizable stencil cards in CAMPAIGNS_CARD_KEYS order and renders via CardFace', () => {
    expect(CAMPAIGNS_CARD_MODULES.map((m) => m.card.key)).toEqual([...CAMPAIGNS_CARD_KEYS]);
    for (const m of CAMPAIGNS_CARD_MODULES) {
      expect(m.card.page).toBe('campaigns');
      expect(m.card.fixed).toBe(false);
      expect('stencil' in m).toBe(true);
    }
    const data = campaignsPageFixture({ phaseId: 'quiet' });
    const wrapper = wrap(data, makeHost());
    for (const m of CAMPAIGNS_CARD_MODULES) {
      expect(renderHook(() => m.useCardState(), { wrapper }).result.current).toEqual({
        status: 'ready',
      });
    }
    const checkFace = (m: CardModule, texts: string[], sizeClass: CardSizeClass = 'large') => {
      const view = render(<CardFace module={m} slot={slotAt(m, sizeClass)} open={vi.fn()} />, {
        wrapper,
      });
      for (const text of texts) expect(screen.getByText(text)).toBeInTheDocument();
      view.unmount();
    };
    checkFace(RAISED_CARD, ['$412,000', 'of $1,200,000', 'Active']);
    checkFace(
      GIFT_RANGE_CARD,
      ['$376,000', '3 pledges', 'Lead gift met', '$240,000 and up'],
      'wide',
    );
    checkFace(CASE_CARD, ['1,840', 'words', 'Draft'], '1x1');
    checkFace(QUIET_PHASE_CARD, ['1', 'of 1 lead gift', 'Lead gift met'], '1x1');
    checkFace(TIMELINE_CARD, ['3', 'of 7 done', 'Quiet Phase', 'Current'], 'wide');
  });

  it('adapts faces across 1x1, wide, large, stale, and phone layouts', () => {
    const open = vi.fn();
    const wrapper = wrap(campaignsPageFixture({ phaseId: 'quiet' }), makeHost());

    const giftView = render(
      <CardFace
        module={GIFT_RANGE_CARD}
        slot={slotAt(GIFT_RANGE_CARD, '1x1', 'full', 1, 1)}
        open={open}
      />,
      { wrapper },
    );
    expect(screen.getByText('$376,000')).toBeInTheDocument();
    expect(screen.queryByText('$240,000 and up')).toBeNull();

    giftView.rerender(
      <CardFace
        module={GIFT_RANGE_CARD}
        slot={slotAt(GIFT_RANGE_CARD, 'wide', 'full', 2, 1)}
        open={open}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /\$240,000 and up/ }));
    expect(open).toHaveBeenCalledWith({ category: 'lead' });

    giftView.rerender(
      <CardFace
        module={GIFT_RANGE_CARD}
        slot={slotAt(GIFT_RANGE_CARD, 'wide', 'full', 2, 1)}
        stale
        open={open}
      />,
    );
    expect(screen.getByText('$376,000')).toBeInTheDocument();
    giftView.unmount();

    const timelineView = render(
      <CardFace
        module={TIMELINE_CARD}
        slot={slotAt(TIMELINE_CARD, 'large', 'full', 4, 2)}
        open={open}
      />,
      { wrapper },
    );
    fireEvent.click(screen.getByRole('button', { name: /Quiet Phase/ }));
    expect(open).toHaveBeenCalledWith({ item: 'quiet' });
    expect(screen.getByRole('button', { name: 'Open timeline' })).toBeInTheDocument();

    mockMatchMedia(true);
    timelineView.rerender(
      <CardFace
        module={TIMELINE_CARD}
        slot={slotAt(TIMELINE_CARD, '1x1', 'full', 1, 1)}
        open={open}
      />,
    );
    expect(screen.queryByRole('list')).toBeNull();
    timelineView.unmount();
  });

  it('enforces summary visibility and confirmed zero without leaking private details', () => {
    const wrapper = wrap(campaignsPageFixture({ phaseId: 'quiet' }), makeHost());

    const r1 = render(
      <CardFace
        module={RAISED_CARD}
        slot={slotAt(RAISED_CARD, 'large', 'summary')}
        open={vi.fn()}
      />,
      { wrapper },
    );
    expect(screen.getByText(/Totals only\./)).toBeInTheDocument();
    expect(screen.queryByText(/Stage Door/)).toBeNull();
    expect(screen.queryByText(/open pledge/)).toBeNull();
    r1.unmount();

    const r2 = render(
      <CardFace
        module={TIMELINE_CARD}
        slot={slotAt(TIMELINE_CARD, 'large', 'summary', 4, 2)}
        open={vi.fn()}
      />,
      { wrapper },
    );
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Quiet Phase')).toBeNull();
    r2.unmount();

    const zeroData = campaignsPageFixture({
      campaigns: [campaignsPageFixture().campaigns[0]],
      campaign: campaignsPageFixture().campaigns[0],
      pledges: [],
    });
    const r3 = render(
      <CardFace module={RAISED_CARD} slot={slotAt(RAISED_CARD, 'large')} open={vi.fn()} />,
      { wrapper: wrap(zeroData, makeHost()) },
    );
    expect(screen.getByText('$0')).toBeInTheDocument();
    expect(screen.getByText('No goal set')).toBeInTheDocument();
    r3.unmount();
  });

  it('keeps loading, failed, empty, and partial read failures distinct and honest', () => {
    const retry = vi.fn();
    const loading = campaignsPageFixture({
      reads: { campaigns: readOf(true, null), pledges: READY, giftTotals: READY },
    });
    expect(
      renderHook(() => RAISED_CARD.useCardState(), { wrapper: wrap(loading) }).result.current,
    ).toEqual({ status: 'loading' });

    const failed = campaignsPageFixture({
      retry,
      reads: { campaigns: readOf(false, 'Down'), pledges: READY, giftTotals: READY },
    });
    for (const m of CAMPAIGNS_CARD_MODULES) {
      const { result } = renderHook(() => m.useCardState(), { wrapper: wrap(failed) });
      expect(result.current.status).toBe('error');
      if (result.current.status === 'error') result.current.retry();
    }
    expect(retry).toHaveBeenCalledTimes(CAMPAIGNS_CARD_MODULES.length);

    const host = makeHost();
    const empty = campaignsPageFixture({ campaigns: [], campaign: null });
    const raisedEmpty = renderHook(() => RAISED_CARD.useCardState(), {
      wrapper: wrap(empty, host),
    });
    if (raisedEmpty.result.current.status === 'empty') raisedEmpty.result.current.action?.onClick();
    expect(host.onNewCampaign).toHaveBeenCalledTimes(1);

    const winter = campaignsPageFixture({ campaign: campaignsPageFixture().campaigns[0] });
    expect(
      renderHook(() => GIFT_RANGE_CARD.useCardState(), { wrapper: wrap(winter, host) }).result
        .current,
    ).toMatchObject({ status: 'empty', title: 'No gift table yet' });
    expect(
      renderHook(() => CASE_CARD.useCardState(), { wrapper: wrap(winter, host) }).result.current,
    ).toMatchObject({ status: 'empty', title: 'No case document yet' });

    const partial = campaignsPageFixture({
      retry,
      giftTotals: {},
      reads: { campaigns: READY, pledges: READY, giftTotals: readOf(false, 'Unavailable') },
    });
    render(<CardFace module={RAISED_CARD} slot={slotAt(RAISED_CARD, 'large')} open={vi.fn()} />, {
      wrapper: wrap(partial),
    });
    expect(screen.getByText('Not available')).toBeInTheDocument();
    expect(screen.getByText('Partial read')).toBeInTheDocument();
    expect(screen.queryByText('$0')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('renders expanded stencils for all five cards and forwards initialFilter', async () => {
    const host = makeHost();
    const wrapper = wrap(campaignsPageFixture(), host);
    const open = vi.fn();
    const collapse = vi.fn();
    const openExpanded = (m: CardModule, initialFilter?: { category?: string; item?: string }) => {
      if (!m.expanded) throw new Error(`Missing expanded on ${m.card.key}`);
      const context: ExpandedStencilContext = {
        card: m.card,
        page: 'campaigns',
        visibility: 'full',
        initialFilter,
        collapse,
        open,
      };
      return render(
        <ExpandedStencilSurface
          stencil={m.expanded}
          context={context}
          title={m.card.title}
          icon={m.icon}
          page="campaigns"
        />,
        { wrapper },
      );
    };

    const p1 = openExpanded(RAISED_CARD);
    expect(screen.getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    p1.unmount();

    const p2 = openExpanded(GIFT_RANGE_CARD, { category: 'lead' });
    expect(screen.getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open quiet phase' }));
    expect(open).toHaveBeenCalledWith('quiet-phase');
    p2.unmount();

    const p3 = openExpanded(CASE_CARD);
    expect(screen.getByTestId('expanded-creator-studio')).toBeInTheDocument();
    p3.unmount();

    const p4 = openExpanded(QUIET_PHASE_CARD);
    expect(screen.getByTestId('expanded-action-queue')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open gift range' }));
    expect(open).toHaveBeenCalledWith('gift-range');
    p4.unmount();

    const p5 = openExpanded(TIMELINE_CARD);
    expect(screen.getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    p5.unmount();
  });
});
