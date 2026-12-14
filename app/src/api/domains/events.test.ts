import { describe, it, expect, vi, beforeEach } from 'vitest';
import { eventsApi } from './events';

vi.mock('../client', () => ({
  default: {
    query: vi.fn(),
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateWhere: vi.fn(),
    invoke: vi.fn(),
    supabase: {
      auth: {
        getUser: vi.fn(),
      },
      from: vi.fn(() => ({
        delete: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => Promise.resolve({ error: null })),
          })),
        })),
      })),
    },
  },
}));

import originalApi from '@api/client';
const api = originalApi as any;
import { DASHBOARD_ENTITY_CREATED_EVENT } from './entityCreation';

describe('eventsApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-4' } },
      error: null,
    });
  });

  it('list fetches events for a nonprofit', async () => {
    api.list.mockResolvedValueOnce({ data: [], error: null });
    await eventsApi.list('np-1');
    expect(api.list).toHaveBeenCalledWith(
      'nonprofit_events',
      { nonprofit_id: 'np-1' },
      { orderBy: 'event_date' },
    );
  });

  it('lists the private auction catalog for a nonprofit, excluding soft-deleted items via deleted_at: null', async () => {
    api.list.mockResolvedValueOnce({ data: [], error: null });
    await eventsApi.listAuctionItems('np-1');
    expect(api.list).toHaveBeenCalledWith(
      'event_auction_items',
      { nonprofit_id: 'np-1', deleted_at: null },
      { orderBy: 'created_at' },
    );
    const [, passedFilters] = api.list.mock.calls[0] as [string, Record<string, unknown>];
    expect(passedFilters).toHaveProperty('deleted_at', null);
  });

  it('creates, updates, and soft deletes auction items', async () => {
    api.create.mockResolvedValueOnce({ data: { id: 'item-1' }, error: null });
    api.update.mockResolvedValue({ data: { id: 'item-1' }, error: null });

    await eventsApi.createAuctionItem({ nonprofit_id: 'np-1', title: 'Gallery package' });
    await eventsApi.updateAuctionItem('item-1', { title: 'Updated package' });
    await eventsApi.deleteAuctionItem('item-1');

    expect(api.create).toHaveBeenCalledWith('event_auction_items', {
      nonprofit_id: 'np-1',
      title: 'Gallery package',
    });
    expect(api.update).toHaveBeenCalledWith('event_auction_items', 'item-1', {
      title: 'Updated package',
    });
    expect(api.update).toHaveBeenLastCalledWith(
      'event_auction_items',
      'item-1',
      expect.objectContaining({ deleted_at: expect.any(String) }),
    );
  });

  it('assigns a catalog row to a night and can return it', async () => {
    api.update.mockResolvedValue({ data: { id: 'item-1' }, error: null });
    await eventsApi.assignAuctionItemToEvent('item-1', 'evt-gala');
    await eventsApi.returnAuctionItemToCatalog('item-1');
    expect(api.update).toHaveBeenCalledWith('event_auction_items', 'item-1', {
      event_id: 'evt-gala',
    });
    expect(api.update).toHaveBeenCalledWith('event_auction_items', 'item-1', {
      event_id: null,
      status: 'Draft',
    });
  });

  it('declares a lot by setting status Active', async () => {
    api.update.mockResolvedValueOnce({ data: { id: 'item-1' }, error: null });
    await eventsApi.declareAuctionItem('item-1');
    expect(api.update).toHaveBeenCalledWith('event_auction_items', 'item-1', { status: 'Active' });
  });

  it('listChronological fetches in ascending order', async () => {
    api.list.mockResolvedValueOnce({ data: [], error: null });
    await eventsApi.listChronological('np-1');
    expect(api.list).toHaveBeenCalledWith(
      'nonprofit_events',
      { nonprofit_id: 'np-1' },
      {
        orderBy: 'event_date',
        ascending: true,
      },
    );
  });

  it('rsvp creates an event_rsvps record', async () => {
    api.create.mockResolvedValueOnce({ data: { id: 'r1' }, error: null });
    await eventsApi.rsvp('e1', 'p1', { note: 'excited!' });
    expect(api.create).toHaveBeenCalledWith('event_rsvps', {
      event_id: 'e1',
      profile_id: 'p1',
      status: 'committed',
      metadata: { note: 'excited!' },
    });
  });

  it('rsvpToEvent creates a simpler RSVP record', async () => {
    api.create.mockResolvedValueOnce({ data: {}, error: null });
    await eventsApi.rsvpToEvent('e1', 'p1');
    expect(api.create).toHaveBeenCalledWith('event_rsvps', {
      event_id: 'e1',
      profile_id: 'p1',
      status: 'committed',
    });
  });

  it('updateField calls api.updateWhere', async () => {
    api.updateWhere.mockResolvedValueOnce({ data: {}, error: null });
    await eventsApi.updateField('nonprofit_events', 'e1', 'status', 'cancelled');
    expect(api.updateWhere).toHaveBeenCalledWith(
      'nonprofit_events',
      { id: 'e1' },
      { status: 'cancelled' },
    );
  });

  it('updateGallery calls api.updateWhere with gallery_images', async () => {
    api.updateWhere.mockResolvedValueOnce({ data: {}, error: null });
    await eventsApi.updateGallery('e1', ['img1.jpg', 'img2.jpg']);
    expect(api.updateWhere).toHaveBeenCalledWith(
      'nonprofit_events',
      { id: 'e1' },
      { gallery_images: ['img1.jpg', 'img2.jpg'] },
    );
  });

  it('createTicketCheckout invokes the consolidated stripe router', async () => {
    api.invoke.mockResolvedValueOnce({ data: { url: 'https://checkout.com' }, error: null });
    await eventsApi.createTicketCheckout({ eventId: 'e1', quantity: 2 });
    expect(api.invoke).toHaveBeenCalledWith('stripe-api', {
      action: 'ticket-checkout',
      eventId: 'e1',
      quantity: 2,
    });
  });

  it('create assigns the current user as creator and broadcasts the refresh event', async () => {
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

    api.create.mockResolvedValueOnce({
      data: { id: 'e1', nonprofit_id: 'np-1', title: 'Community Gala' },
      error: null,
    });

    await eventsApi.create({ nonprofit_id: 'np-1', title: 'Community Gala' });

    expect(api.create).toHaveBeenCalledWith(
      'nonprofit_events',
      expect.objectContaining({
        nonprofit_id: 'np-1',
        title: 'Community Gala',
        created_by: 'user-4',
      }),
    );
    expect(
      dispatchSpy.mock.calls.some(([event]) => event.type === DASHBOARD_ENTITY_CREATED_EVENT),
    ).toBe(true);

    dispatchSpy.mockRestore();
  });
});
