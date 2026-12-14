import React from 'react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

vi.mock('@contexts/WorkspaceDataContext', () => ({ useWorkspaceData: vi.fn() }));
vi.mock('@api', () => ({
  eventsApi: { listAuctionItems: vi.fn(), listTicketTypes: vi.fn() },
  grantsApi: { listApplicationsEnriched: vi.fn() },
  grantMilestonesApi: { listForNonprofit: vi.fn() },
  fiscalPeriodsApi: { list: vi.fn() },
  financialsApi: { listRecurringExpenses: vi.fn(), listInvoices: vi.fn() },
}));

import { eventsApi, financialsApi, fiscalPeriodsApi, grantMilestonesApi, grantsApi } from '@api';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import {
  EventsPageDataProvider,
  EventsPageDataValue,
  useEventsPageData,
} from './EventsPageDataProvider';
import { eventsPageFixture, FIXTURE_NOW } from './eventsPageFixture';

describe('EventsPageDataProvider', () => {
  const refresh = vi.fn();
  const lists = [
    eventsApi.listAuctionItems,
    grantsApi.listApplicationsEnriched,
    grantMilestonesApi.listForNonprofit,
    fiscalPeriodsApi.list,
    financialsApi.listRecurringExpenses,
    financialsApi.listInvoices,
    eventsApi.listTicketTypes,
  ] as unknown as Mock[];
  const benefit = { id: 'e1', title: 'Benefit', event_date: '2026-12-01T18:00:00' };

  function arrange(workspace: Record<string, unknown> = {}, failing?: Mock) {
    lists.forEach((list) => list.mockResolvedValue({ data: [], error: null }));
    failing?.mockRejectedValue(new Error('offline'));
    vi.mocked(useWorkspaceData).mockReturnValue({
      nonprofit: { name: ' Harbor Civic Arts ', ein: null },
      events: [benefit],
      rsvps: [{ event_id: 'e1', status: 'committed' }],
      tickets: [],
      refresh,
      ...workspace,
    } as unknown as ReturnType<typeof useWorkspaceData>);
    return renderHook(() => useEventsPageData(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <EventsPageDataProvider nonprofitId="np-1" now={FIXTURE_NOW}>
          {children}
        </EventsPageDataProvider>
      ),
    });
  }

  beforeEach(() => vi.clearAllMocks());

  it('reads once, and says loading until each read is back', async () => {
    const { result } = arrange();
    expect(result.current.reads.auction.state).toBe('loading');
    expect(result.current.reads.ticketTypes.state).toBe('loading');
    expect(result.current.auctionItems).toBeNull();
    await waitFor(() => expect(result.current.reads.ticketTypes.state).toBe('ready'));
    expect(result.current.reads.auction.state).toBe('ready');
    expect(result.current.ticketTypes).toEqual({ eventId: 'e1', types: [] });
    expect(result.current.letterhead).toEqual({ name: 'Harbor Civic Arts', ein: null });
    expect(result.current.rsvps).toHaveLength(1);
    expect(result.current.volunteerShifts).toBeNull();
    expect(eventsApi.listTicketTypes).toHaveBeenCalledWith('e1');
    lists.forEach((list) => expect(list).toHaveBeenCalledTimes(1));
  });

  it('marks one failed read failed and keeps the rest', async () => {
    const { result } = arrange({ rsvps: undefined }, lists[0]);
    await waitFor(() => expect(result.current.reads.grantDates.state).toBe('ready'));
    expect(result.current.reads.auction).toEqual({ state: 'failed', error: 'offline' });
    expect(result.current.auctionItems).toBeNull();
    expect(result.current.rsvps).toBeNull();
  });

  it('reads no ticket types when no event is coming', async () => {
    const { result } = arrange({ events: [{ ...benefit, event_date: '2026-10-10T11:00:00' }] });
    await waitFor(() => expect(result.current.reads.auction.state).toBe('ready'));
    expect(result.current.reads.ticketTypes.state).toBe('ready');
    expect(result.current.ticketTypes).toBeNull();
    expect(eventsApi.listTicketTypes).not.toHaveBeenCalled();
  });

  it('retry refreshes the workspace and reads everything again', async () => {
    const { result } = arrange();
    await waitFor(() => expect(result.current.reads.auction.state).toBe('ready'));
    act(() => result.current.retry());
    expect(refresh).toHaveBeenCalledWith({ background: true });
    expect(result.current.reads.auction.state).toBe('loading');
    await waitFor(() => expect(result.current.reads.auction.state).toBe('ready'));
    lists.forEach((list) => expect(list).toHaveBeenCalledTimes(2));
  });

  it('hands cards a fixture by value, and throws with no provider above', () => {
    const value = eventsPageFixture();
    const { result } = renderHook(() => useEventsPageData(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <EventsPageDataValue value={value}>{children}</EventsPageDataValue>
      ),
    });
    expect(result.current).toBe(value);
    expect(() => renderHook(() => useEventsPageData())).toThrow(/EventsPageDataProvider/);
  });
});
