import * as React from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { eventsApi } from '@api';
import type { ExpandedStencilContext } from '@features/widgets';
import { readOf } from '../data/eventsPageData';
import { EventsPageDataValue } from '../data/EventsPageDataProvider';
import { eventsPageFixture, FIXTURE_NOW, SHOWCASE } from '../data/eventsPageFixture';
import { EventsCardDoorsProvider } from './primaryCards';
import { AUCTION_CARD } from './operationsCards';
import { useAuctionExpandedModel } from './auctionExpanded';

function ctx(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: AUCTION_CARD.card,
    page: 'events',
    visibility,
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('useAuctionExpandedModel', () => {
  it('builds a 3-lane kanban-board model from auction catalog lots', () => {
    const data = eventsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: data },
        React.createElement(EventsCardDoorsProvider, { value: { now: FIXTURE_NOW } }, children),
      );
    const { result } = renderHook(() => useAuctionExpandedModel(ctx('full')), { wrapper });
    expect(result.current.lanes.map((l) => l.id)).toEqual(['draft', 'active', 'sold']);
    expect(result.current.headerActions?.some((a) => Boolean(a.confirm))).toBe(true);
  });

  it('hides lot titles and write actions at summary visibility', () => {
    const data = eventsPageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: data },
        React.createElement(EventsCardDoorsProvider, { value: { now: FIXTURE_NOW } }, children),
      );
    const { result } = renderHook(() => useAuctionExpandedModel(ctx('summary')), { wrapper });
    expect(result.current.headerActions ?? []).toHaveLength(0);
    expect(
      result.current.lanes.flatMap((l) => l.cards).every((c) => /^Lot \d+$/.test(c.title)),
    ).toBe(true);
  });

  it('routes open-paddles, open-event, retry-auction, and rolls back failed declare-lot', async () => {
    const retry = vi.fn();
    const onSelectEvent = vi.fn();
    const context = ctx('full');
    const data = eventsPageFixture({ retry });
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: data },
        React.createElement(
          EventsCardDoorsProvider,
          { value: { now: FIXTURE_NOW, onSelectEvent, auctionFocusEventId: SHOWCASE } },
          children,
        ),
      );
    const { result } = renderHook(() => useAuctionExpandedModel(context), { wrapper });

    await act(async () => {
      await result.current.handlers?.onAction?.({ actionId: 'open-paddles' });
    });
    expect(context.open).toHaveBeenCalledWith('collateral');

    await act(async () => {
      await result.current.handlers?.onAction?.({ actionId: 'open-event' });
    });
    expect(context.collapse).toHaveBeenCalledTimes(1);
    expect(onSelectEvent).toHaveBeenCalledWith(SHOWCASE);

    const declareSpy = vi
      .spyOn(eventsApi, 'declareAuctionItem')
      .mockResolvedValueOnce({ data: null, error: { message: 'Permission denied' } } as never);
    await act(async () => {
      await result.current.handlers?.onAction?.({ actionId: 'declare-lot' });
    });
    expect(result.current.error).toBe('Permission denied');
    declareSpy.mockRestore();

    const failedData = eventsPageFixture({
      retry,
      reads: {
        ...data.reads,
        auction: readOf(false, 'Catalog unavailable'),
      },
    });
    const failedWrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        EventsPageDataValue,
        { value: failedData },
        React.createElement(EventsCardDoorsProvider, { value: { now: FIXTURE_NOW } }, children),
      );
    const failedHook = renderHook(() => useAuctionExpandedModel(ctx('full')), {
      wrapper: failedWrapper,
    });
    expect(failedHook.result.current.headerActions?.[0]?.id).toBe('retry-auction');
    await act(async () => {
      await failedHook.result.current.handlers?.onAction?.({ actionId: 'retry-auction' });
    });
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
