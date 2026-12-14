import { describe, expect, it } from 'vitest';

import type { AuctionItem } from './types';
import {
  CATALOG_SCOPE,
  addableCatalogItems,
  auctionStatusLabel,
  catalogInventory,
  cartItems,
  declarableCartItems,
  displayedAuctionItems,
  matchesAuctionSearch,
  nextSurfaceAfterCreate,
  returnToCatalogPatch,
} from './auctionCart';

const item = (over: Partial<AuctionItem> & Pick<AuctionItem, 'id'>): AuctionItem => ({
  title: over.title ?? 'Lot',
  value: '100',
  startingBid: '50',
  donor: over.donor ?? 'Rotary',
  status: over.status ?? 'Draft',
  image: '',
  eventId: over.eventId ?? 'unlinked',
  ...over,
});

describe('auctionCart', () => {
  const warehouse = item({ id: 'w1', title: 'Weekend at the cabin' });
  const onNight = item({ id: 'n1', eventId: 'evt-gala', title: 'Wine crate' });
  const listed = item({ id: 'n2', eventId: 'evt-gala', status: 'Active', title: 'Painting' });
  const sold = item({ id: 'n3', eventId: 'evt-gala', status: 'Sold', title: 'Necklace' });
  const otherNight = item({ id: 'o1', eventId: 'evt-other', title: 'Other lot' });
  const items = [warehouse, onNight, listed, sold, otherNight];

  it('keeps unsold unlinked rows in the warehouse', () => {
    expect(catalogInventory(items).map((row) => row.id)).toEqual(['w1']);
  });

  it('scopes the cart to one night, including sold lots', () => {
    expect(cartItems(items, 'evt-gala').map((row) => row.id)).toEqual(['n1', 'n2', 'n3']);
  });

  it('offers only warehouse rows to add, never sold or already assigned', () => {
    expect(addableCatalogItems(items).map((row) => row.id)).toEqual(['w1']);
  });

  it('declares only Draft lots already on that night', () => {
    expect(declarableCartItems(items, 'evt-gala').map((row) => row.id)).toEqual(['n1']);
  });

  it('switches displayed rows between warehouse and cart', () => {
    expect(displayedAuctionItems(items, CATALOG_SCOPE).map((row) => row.id)).toEqual(['w1']);
    expect(displayedAuctionItems(items, 'evt-gala').map((row) => row.id)).toEqual([
      'n1',
      'n2',
      'n3',
    ]);
  });

  it('labels Active as Listed so the UI does not claim bidding', () => {
    expect(auctionStatusLabel('Active')).toBe('Listed');
    expect(auctionStatusLabel('Draft')).toBe('Draft');
    expect(auctionStatusLabel('Sold')).toBe('Sold');
  });

  it('continues into the cart only for gala and auction creates', () => {
    expect(nextSurfaceAfterCreate('gala', 'evt-1')).toEqual({
      subsection: 'auction',
      eventId: 'evt-1',
    });
    expect(nextSurfaceAfterCreate('auction', 'evt-1')?.subsection).toBe('auction');
    expect(nextSurfaceAfterCreate('workshop', 'evt-1')).toBeNull();
    expect(nextSurfaceAfterCreate('gala', null)).toBeNull();
  });

  it('matches search on title or donor, ignoring case', () => {
    expect(matchesAuctionSearch(warehouse, 'cabin')).toBe(true);
    expect(matchesAuctionSearch(warehouse, 'ROTARY')).toBe(true);
    expect(matchesAuctionSearch(warehouse, 'necklace')).toBe(false);
    expect(matchesAuctionSearch(warehouse, '  ')).toBe(true);
  });

  it('returns unsold lots to the warehouse as Draft, and refuses Sold', () => {
    expect(returnToCatalogPatch(listed)).toEqual({ eventId: 'unlinked', status: 'Draft' });
    expect(returnToCatalogPatch(onNight)).toEqual({ eventId: 'unlinked', status: 'Draft' });
    expect(returnToCatalogPatch(sold)).toBeNull();
  });
});
